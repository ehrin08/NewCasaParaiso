import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { createPasswordReset } from '../../../src/auth/reset.ts';
import { fail, flowSetup, me, neverReachedMain, session } from './fakes.ts';

const apiError = (status: number, code: string) => new AuthApiError('x', status, code);
const offline = () => new AuthRetryableFetchError('offline', 0);
const password = { password: 'new-secret-1' };

async function setup(...replies: (Response | Error)[]) {
  const t = await flowSetup(...replies);
  t.script.verifyOtp = [{ session: session('recovery') }];
  return { ...t, reset: createPasswordReset(t.deps, 'hash123') };
}

test('nothing happens until Save is pressed', async () => {
  const t = await setup();
  expect(t.log).toEqual([]);
});

test('link, then password, then /api/me, then main client', async () => {
  const t = await setup();
  expect(await t.reset.save(password)).toEqual({ kind: 'signed_in', home: 'appointments' });
  expect(t.log).toEqual(['temp.verifyOtp', 'temp.updateUser', 'GET /api/me', 'setSession']);
  expect(t.argsOf('verifyOtp')).toEqual([[{ token_hash: 'hash123', type: 'recovery' }]]);
  expect(t.argsOf('updateUser')).toEqual([[password]]);
});

test('an expired or used link changes nothing', async () => {
  const t = await setup();
  t.script.verifyOtp = [{ error: apiError(403, 'otp_expired') }];
  expect(await t.reset.save(password)).toEqual({ kind: 'link_invalid' });
  expect(t.log).toEqual(['temp.verifyOtp']);
  expect(neverReachedMain(t)).toBe(true);
});

test('if the link cannot be checked, Save can be pressed again', async () => {
  const t = await setup();
  t.script.verifyOtp = [{ error: offline() }, { session: session('recovery') }];
  expect(await t.reset.save(password)).toEqual({ kind: 'unavailable' });
  expect(await t.reset.save(password)).toMatchObject({ kind: 'signed_in' });
});

describe('saving fails: the session is kept and the link is not used twice', () => {
  test.each([
    ['same password', apiError(422, 'same_password'), 'same_password'],
    ['weak password', apiError(422, 'weak_password'), 'password_rejected'],
    ['network', offline(), 'unavailable'],
    ['limit', apiError(429, 'over_request_rate_limit'), 'rate_limited'],
    ['unknown', apiError(400, 'something_new'), 'error'],
  ])('%s', async (_name, error, kind) => {
    const t = await setup();
    t.script.updateUser = [{ error }, {}];
    expect(await t.reset.save(password)).toMatchObject({ kind });
    expect(neverReachedMain(t)).toBe(true);
    expect(await t.reset.save(password)).toMatchObject({ kind: 'signed_in' });
    expect(t.log.filter((c) => c === 'temp.verifyOtp')).toHaveLength(1);
    expect(t.clientCount()).toBe(1);
  });
});

test('a session that no longer exists means the link is used up', async () => {
  const t = await setup();
  t.script.updateUser = [{ error: new AuthSessionMissingError() }];
  expect(await t.reset.save(password)).toEqual({ kind: 'link_invalid' });
});

test('saved, but /api/me fails: pressing Save again finishes', async () => {
  const t = await setup(new TypeError('offline'), me());
  t.script.updateUser = [{}, { error: apiError(422, 'same_password') }];
  expect(await t.reset.save(password)).toEqual({ kind: 'unavailable' });
  expect(neverReachedMain(t)).toBe(true);
  expect(await t.reset.save(password)).toEqual({ kind: 'signed_in', home: 'appointments' });
});

test('an inactive account never reaches the main client and gets the notice', async () => {
  const t = await setup(fail(403, 'account_inactive'));
  expect(await t.reset.save(password)).toEqual({ kind: 'inactive' });
  expect(neverReachedMain(t)).toBe(true);
  expect(t.log).toContain('temp.signOut');
  expect(t.controller.getState()).toMatchObject({ status: 'signed_out', notice: 'inactive' });
});

describe('an inactive person and the session stored in this browser', () => {
  const own = { ...session('recovery'), user: { id: 'id-ana', email: 'ana@example.com' } };
  const storedAs = async (id: string) => {
    const t = await setup(fail(403, 'account_inactive'));
    t.script.verifyOtp = [{ session: own }];
    t.storage.setItem('casa.lastActivity', String(t.clock.now()));
    t.storage.setItem('casa.auth', JSON.stringify({ ...session('stored'), user: { id } }));
    await t.controller.check();
    expect(await t.reset.save(password)).toEqual({ kind: 'inactive' });
    return t;
  };

  test("another person's session is left alone", async () => {
    const t = await storedAs('id-ben');
    expect(t.shared.values.get('casa.auth')).toContain('id-ben');
    expect(t.log.filter((call) => call.startsWith('revoke'))).toEqual([]);
    expect(t.controller.getState()).toEqual({ status: 'signed_in', userId: 'id-ben' });
    expect(t.log).toContain('temp.signOut');
  });

  test("the same person's session is ended, with the notice", async () => {
    const t = await storedAs('id-ana');
    expect(t.shared.values.has('casa.auth')).toBe(false);
    expect(t.log).toContain('revoke stored');
    expect(t.controller.getState()).toMatchObject({ status: 'signed_out', notice: 'inactive' });
  });
});

test.each(['no_profile', 'email_unverified'])(
  '%s is final: the temporary session is ended, with no inactive notice (finding 8)',
  async (code) => {
    const t = await setup(fail(403, code));
    await t.reset.save(password);
    expect(t.log).toContain('temp.signOut');
    expect(t.controller.getState()).toMatchObject({ notice: null });
  },
);

test('two presses at once use the link once', async () => {
  const t = await setup();
  const [first, second] = await Promise.all([t.reset.save(password), t.reset.save(password)]);
  expect(second).toEqual(first);
  expect(t.log.filter((c) => c === 'temp.verifyOtp')).toHaveLength(1);
});

describe('a save whose answer was lost', () => {
  const same = () => apiError(422, 'same_password');

  test('repeated with the same password, "same password" means it was saved', async () => {
    const t = await setup();
    t.script.updateUser = [{ error: offline() }, { error: same() }];
    expect(await t.reset.save(password)).toEqual({ kind: 'unavailable' });
    expect(await t.reset.save(password)).toEqual({ kind: 'signed_in', home: 'appointments' });
  });

  test('a different password is still compared as usual', async () => {
    const t = await setup();
    t.script.updateUser = [{ error: offline() }, { error: same() }];
    await t.reset.save(password);
    expect(await t.reset.save({ password: 'the-old-one-1' })).toEqual({ kind: 'same_password' });
  });

  test('an answered failure is not remembered', async () => {
    const t = await setup();
    t.script.updateUser = [{ error: apiError(429, 'over_request_rate_limit') }, { error: same() }];
    await t.reset.save(password);
    expect(await t.reset.save(password)).toEqual({ kind: 'same_password' });
  });
});
