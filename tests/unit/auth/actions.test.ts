import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { createAuthActions } from '../../../src/auth/actions.ts';
import { fail, flowSetup, me, neverReachedMain, session, signedInTab } from './fakes.ts';

const reference = expect.stringMatching(/^B-/);
const apiError = (status: number, code: string) => new AuthApiError('x', status, code);
const emailLimit = apiError(429, 'over_email_send_rate_limit');

const newPerson = {
  name: '  Ana ',
  email: ' Ana@Example.com ',
  phone: ' 0917 ',
  password: ' secret-1 ',
  captchaToken: 'captcha',
};

describe('sign up', () => {
  test('sends trimmed fields, a lower-case email, the password as typed and the token', async () => {
    const t = await flowSetup();
    expect(await createAuthActions(t.deps).signUp(newPerson)).toEqual({
      kind: 'sent',
      email: 'ana@example.com',
    });
    expect(t.argsOf('signUp')).toEqual([
      [
        {
          email: 'ana@example.com',
          password: ' secret-1 ',
          options: { data: { name: 'Ana', phone: '0917' }, captchaToken: 'captcha' },
        },
      ],
    ]);
    expect(neverReachedMain(t)).toBe(true);
  });

  test('a failed email send looks like success', async () => {
    const t = await flowSetup();
    t.script.signUp = [{ error: emailLimit }];
    expect(await createAuthActions(t.deps).signUp(newPerson)).toMatchObject({ kind: 'sent' });
  });

  test('passes other outcomes on', async () => {
    const t = await flowSetup();
    t.script.signUp = [{ error: apiError(400, 'captcha_failed') }];
    expect(await createAuthActions(t.deps).signUp(newPerson)).toEqual({ kind: 'captcha_failed' });
  });
});

describe.each([
  ['resendVerification', 'resend'],
  ['forgotPassword', 'resetPasswordForEmail'],
] as const)('%s', (action, method) => {
  const input = { email: ' Ana@Example.com ', captchaToken: 'captcha' };

  test('normalises the email and sends the CAPTCHA token', async () => {
    const t = await flowSetup();
    expect(await createAuthActions(t.deps)[action](input)).toEqual({ kind: 'sent' });
    const options = { captchaToken: 'captcha' };
    expect(t.argsOf(method)).toEqual(
      method === 'resend'
        ? [[{ type: 'signup', email: 'ana@example.com', options }]]
        : [['ana@example.com', options]],
    );
  });

  test('a failed email send looks like success', async () => {
    const t = await flowSetup();
    t.script[method] = [{ error: new AuthRetryableFetchError('Error sending email', 500) }];
    expect(await createAuthActions(t.deps)[action](input)).toEqual({ kind: 'sent' });
  });

  test('a network failure is shown', async () => {
    const t = await flowSetup();
    t.script[method] = [{ error: new AuthRetryableFetchError('offline', 0) }];
    expect(await createAuthActions(t.deps)[action](input)).toEqual({ kind: 'unavailable' });
  });
});

describe('sign in', () => {
  const input = { email: ' Ana@Example.com ', password: 'secret-12', captchaToken: 'captcha' };
  const rightPassword = async (...replies: (Response | Error)[]) => {
    const t = await flowSetup(...replies);
    t.script.signInWithPassword = [{ session: session('temp-token') }];
    return t;
  };

  test('asks /api/me before the main client gets the session, time stored first', async () => {
    const t = await rightPassword(me('receptionist'));
    expect(await createAuthActions(t.deps).signIn(input)).toEqual({
      kind: 'signed_in',
      home: 'reception',
    });
    expect(t.log).toEqual(['temp.signInWithPassword', 'GET /api/me', 'setSession']);
    expect(t.shared.log).toEqual(['set casa.lastActivity', 'set casa.auth']);
    expect(t.server.calls[0]!.authorization).toBe('Bearer temp-token');
    expect(t.argsOf('signInWithPassword')).toEqual([
      [{ email: 'ana@example.com', password: 'secret-12', options: { captchaToken: 'captcha' } }],
    ]);
    expect(t.controller.getState()).toEqual({ status: 'signed_in' });
  });

  test.each([
    ['super_admin', 'admin'],
    ['admin', 'admin'],
    ['receptionist', 'reception'],
    ['therapist', 'therapist'],
    ['customer', 'appointments'],
  ])('%s lands on %s', async (role, home) => {
    const t = await rightPassword(me(role));
    expect(await createAuthActions(t.deps).signIn(input)).toEqual({ kind: 'signed_in', home });
  });

  test('an inactive account never reaches the main client', async () => {
    const t = await rightPassword(fail(403, 'account_inactive'));
    expect(await createAuthActions(t.deps).signIn(input)).toEqual({ kind: 'inactive' });
    expect(neverReachedMain(t)).toBe(true);
    expect(t.argsOf('signOut')).toEqual([[{ scope: 'local' }]]);
  });

  test.each([
    ['email_unverified', fail(403, 'email_unverified'), { kind: 'unverified', email: 'ana@example.com' }],
    ['no_profile', fail(403, 'no_profile'), { kind: 'no_profile', reference: '7KQ2M9XA' }],
    ['429', fail(429, 'rate_limited'), { kind: 'rate_limited' }],
    ['500', fail(500, 'internal'), { kind: 'error', reference: '7KQ2M9XA' }],
    ['401', fail(401, 'unauthenticated'), { kind: 'error', reference: '7KQ2M9XA' }],
    ['network', new TypeError('offline'), { kind: 'unavailable' }],
  ])('/api/me answering %s leaves no session', async (_name, reply, result) => {
    const t = await rightPassword(reply);
    expect(await createAuthActions(t.deps).signIn(input)).toEqual(result);
    expect(neverReachedMain(t)).toBe(true);
  });

  test.each([
    ['wrong password', apiError(400, 'invalid_credentials'), { kind: 'wrong_details' }],
    ['unverified', apiError(400, 'email_not_confirmed'), { kind: 'unverified', email: 'ana@example.com' }],
    ['limit', apiError(429, 'over_request_rate_limit'), { kind: 'rate_limited' }],
    ['unknown', apiError(400, 'something_new'), { kind: 'error', reference }],
  ])('%s: no call to our server and no session', async (_name, error, result) => {
    const t = await flowSetup();
    t.script.signInWithPassword = [{ error }];
    expect(await createAuthActions(t.deps).signIn(input)).toEqual(result);
    expect(t.log).toEqual(['temp.signInWithPassword']);
    expect(neverReachedMain(t)).toBe(true);
  });

  test('if the main client cannot take the session, it is a network error', async () => {
    const t = await rightPassword();
    t.auth.setSessionError = new AuthRetryableFetchError('offline', 0);
    expect(await createAuthActions(t.deps).signIn(input)).toEqual({ kind: 'unavailable' });
    expect(t.shared.values.has('casa.auth')).toBe(false);
  });

  test('a new submit removes the old notice', async () => {
    const t = await flowSetup();
    await t.controller.end('inactivity');
    t.script.signInWithPassword = [{ error: apiError(400, 'invalid_credentials') }];
    await createAuthActions(t.deps).signIn(input);
    expect(t.controller.getState()).toMatchObject({ notice: null });
  });
});

test('sign out clears this browser', async () => {
  const tab = await signedInTab();
  const actions = createAuthActions({
    temporary: () => {
      throw new Error('not needed');
    },
    fetch: async () => me(),
    session: tab.controller,
  });
  expect(await actions.signOut()).toEqual({ kind: 'signed_out' });
  expect(tab.auth.calls).toContain('revoke access-1');
  expect(tab.shared.values.has('casa.auth')).toBe(false);
});

test('sign-in resolves with a browser code when the session cannot be stored', async () => {
  const t = await flowSetup();
  t.script.signInWithPassword = [{ session: session() }];
  t.auth.setSession = async () => {
    throw new Error('quota');
  };
  expect(await createAuthActions(t.deps).signIn({ email: 'ana@example.com', password: 'secret-1' })).toEqual({
    kind: 'error',
    reference: expect.stringMatching(/^B-/),
  });
  expect(t.shared.values.has('casa.auth')).toBe(false);
});
