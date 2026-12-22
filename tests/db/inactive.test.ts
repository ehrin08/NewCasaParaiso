// A switched-off account and a changed role count at once (AC-22, 30, 38). These accounts
// are made here, so the shared ones are never switched off.
import { beforeAll, describe, expect, test } from 'vitest';
import { randomPassword } from '../../scripts/lib/accounts.ts';
import {
  api,
  newAccount,
  ok,
  resetSession,
  session,
  signIn,
  useSuite,
  type Account,
} from './helpers.ts';

const suite = useSuite();

const inactive = { status: 403, body: { error: { code: 'account_inactive' } } };

const setActive = (id: string, active: boolean) =>
  suite.db.query('update app.profiles set is_active = $2 where id = $1', [id, active]);

describe('switching an account off', () => {
  let account: Account;
  let token: string;

  beforeAll(async () => {
    account = await newAccount(suite);
    ({ token } = await session(account.email, account.password));
  });

  test('the very next request is refused, with the token already issued', async () => {
    expect((await api('/api/me', token)).status).toBe(200);
    await setActive(account.id, false);
    expect(await api('/api/me', token)).toMatchObject(inactive);
    expect(await api('/api/home/appointments', token)).toMatchObject(inactive);
  });

  test('the right password gives no usable session, a wrong one only says invalid', async () => {
    const right = await signIn(account.email, account.password);
    // Supabase does not know the flag; our API refuses the session it gives.
    expect(await api('/api/me', right.token)).toMatchObject(inactive);
    const wrong = await signIn(account.email, randomPassword());
    expect(wrong.code).toBe('invalid_credentials');
  });

  test('a completed reset is still refused', async () => {
    const reset = await resetSession(suite, account.email);
    ok(await reset.client.auth.updateUser({ password: randomPassword() }));
    expect(await api('/api/me', reset.token)).toMatchObject(inactive);
  });
});

test('a changed role applies on the next request', async () => {
  const account = await newAccount(suite);
  const { token } = await session(account.email, account.password);
  expect((await api('/api/home/appointments', token)).status).toBe(200);
  await suite.db.query("update app.profiles set role = 'receptionist' where id = $1", [account.id]);
  expect((await api('/api/home/appointments', token)).status).toBe(403);
  expect((await api('/api/home/reception', token)).status).toBe(200);
});
