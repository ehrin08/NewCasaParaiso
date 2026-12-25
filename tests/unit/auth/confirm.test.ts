import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { confirmEmail } from '../../../src/auth/confirm.ts';
import { fail, flowSetup, me, neverReachedMain, session } from './fakes.ts';

const input = {
  email: ' Ana@Example.com ',
  password: 'secret-12',
  token: '0123456789',
  captchaToken: 'captcha',
};
const apiError = (status: number, code: string) => new AuthApiError('x', status, code);
const unverified = { error: apiError(400, 'email_not_confirmed') };

async function setup(...replies: (Response | Error)[]) {
  const t = await flowSetup(...replies);
  t.script.signInWithPassword = [unverified];
  t.script.verifyOtp = [{ session: session('verified', 'ana@example.com') }];
  return t;
}

test('unverified, right password: password, then link, then /api/me, then main client', async () => {
  const t = await setup();
  expect(await confirmEmail(t.deps, input)).toEqual({ kind: 'signed_in', home: 'appointments' });
  expect(t.log).toEqual([
    'temp.signInWithPassword',
    'temp.verifyOtp',
    'GET /api/me',
    'setSession',
  ]);
  expect(t.argsOf('verifyOtp')).toEqual([
    [{ email: 'ana@example.com', token: '0123456789', type: 'email' }],
  ]);
});

describe('wrong password never uses the link', () => {
  test.each([
    ['wrong details', apiError(400, 'invalid_credentials'), 'wrong_details'],
    ['limit', apiError(429, 'over_request_rate_limit'), 'rate_limited'],
    ['captcha', apiError(400, 'captcha_failed'), 'captcha_failed'],
    ['network', new AuthRetryableFetchError('offline', 0), 'unavailable'],
    ['unknown', apiError(400, 'something_new'), 'error'],
  ])('%s', async (_name, error, kind) => {
    const t = await setup();
    t.script.signInWithPassword = [{ error }];
    expect(await confirmEmail(t.deps, input)).toMatchObject({ kind });
    expect(t.log).toEqual(['temp.signInWithPassword']);
    expect(neverReachedMain(t)).toBe(true);
  });
});

test('already verified: the right password signs in and the link is left alone', async () => {
  const t = await setup(me('therapist'));
  t.script.signInWithPassword = [{ session: session('known') }];
  expect(await confirmEmail(t.deps, input)).toEqual({ kind: 'signed_in', home: 'therapist' });
  expect(t.log).not.toContain('temp.verifyOtp');
});

test('an expired, used or foreign token is "no longer valid"', async () => {
  const t = await setup();
  t.script.verifyOtp = [{ error: apiError(403, 'otp_expired') }];
  expect(await confirmEmail(t.deps, input)).toEqual({ kind: 'link_invalid' });
  expect(t.log).not.toContain('GET /api/me');
  expect(neverReachedMain(t)).toBe(true);
});

test.each(['someone@else.com', undefined])(
  'a session for the email %s is thrown away',
  async (email) => {
    const t = await setup();
    t.script.verifyOtp = [{ session: { ...session(), user: { email } } }];
    expect(await confirmEmail(t.deps, input)).toEqual({ kind: 'link_invalid' });
    expect(t.log).not.toContain('GET /api/me');
    expect(t.log).toContain('temp.signOut');
    expect(neverReachedMain(t)).toBe(true);
  },
);

test('the returned email is compared without regard to capitals', async () => {
  const t = await setup();
  t.script.verifyOtp = [{ session: session('verified', 'Ana@Example.com') }];
  expect(await confirmEmail(t.deps, input)).toMatchObject({ kind: 'signed_in' });
});

test.each([
  ['before verifying', true],
  ['after verifying', false],
])('an inactive account never reaches the main client (%s)', async (_name, alreadyVerified) => {
  const t = await setup(fail(403, 'account_inactive'));
  if (alreadyVerified) t.script.signInWithPassword = [{ session: session() }];
  expect(await confirmEmail(t.deps, input)).toEqual({ kind: 'inactive' });
  expect(neverReachedMain(t)).toBe(true);
});

test('a network failure while using the link', async () => {
  const t = await setup();
  t.script.verifyOtp = [{ error: new AuthRetryableFetchError('offline', 0) }];
  expect(await confirmEmail(t.deps, input)).toEqual({ kind: 'unavailable' });
});
