// What Supabase Auth really does with links, passwords and sessions: "Try first" 3, 4, 5,
// 6(a), (b), (d) and the security tests of design 0003, section 11. These stay, so a change
// in Supabase shows up. Nothing here sends email. Link checks and sign-ins are limited.
import { describe, expect, test } from 'vitest';
import { DUMMY_CAPTCHA_TOKEN, publicClient, randomPassword } from '../../scripts/lib/accounts.ts';
import {
  isVerified,
  newAccount,
  ok,
  resetSession,
  session,
  signIn,
  useSuite,
  verifyOtp,
} from './helpers.ts';

const suite = useSuite();

/** A sign-up made the way the public one is, without its email. */
async function signUp(email = suite.run.email(), password = randomPassword()) {
  const { data } = ok(
    await suite.admin.auth.admin.generateLink({ type: 'signup', email, password }),
  );
  return { email, password, otp: data.properties!.email_otp };
}

test('sign-in without a CAPTCHA token is refused', async () => {
  const account = await newAccount(suite);
  const { error } = await publicClient().auth.signInWithPassword({
    email: account.email,
    password: account.password,
  });
  expect(error?.code).toBe('captcha_failed');
});

test('the emailed code has the 10 digits set in the dashboard', async () => {
  const { otp } = await signUp();
  expect(/^[0-9]{10}$/.test(otp)).toBe(true);
});

test('unverified: the right password says not confirmed, a wrong one says invalid', async () => {
  const account = await signUp();
  const right = await signIn(account.email, account.password);
  expect(right.code).toBe('email_not_confirmed');
  expect(Boolean(right.token)).toBe(false);
  expect((await signIn(account.email, randomPassword())).code).toBe('invalid_credentials');
});

test('a second sign-up link does not replace the password (test:link relies on this)', async () => {
  const account = await signUp();
  await signUp(account.email);
  expect((await signIn(account.email, account.password)).code).toBe('email_not_confirmed');
});

test("B's email with A's token is refused; A's token still works once, for A only", async () => {
  const a = await signUp();
  const b = await signUp();
  const use = (email: string) =>
    verifyOtp(publicClient(), { email, token: a.otp, type: 'email' });

  const crossed = await use(b.email);
  expect(crossed.error?.code).toBe('otp_expired');
  expect(Boolean(crossed.data.session)).toBe(false);
  expect(await isVerified(suite.db, a.email)).toBe(false);
  expect(await isVerified(suite.db, b.email)).toBe(false);

  const own = ok(await use(a.email));
  expect(own.data.session?.user.email).toBe(a.email);
  expect(await isVerified(suite.db, b.email)).toBe(false);

  // A used link makes no session (AC-18).
  const again = await use(a.email);
  expect(again.error?.code).toBe('otp_expired');
  expect(Boolean(again.data.session)).toBe(false);
});

describe('reset of an unverified account, in order', () => {
  test('the token verifies and ends the first password before the new one is saved', async () => {
    const account = await newAccount(suite, { verified: false });
    const reset = await resetSession(suite, account.email);

    expect(await isVerified(suite.db, account.email)).toBe(true);
    expect((await signIn(account.email, account.password)).code).toBe('invalid_credentials');

    const password = randomPassword();
    ok(await reset.client.auth.updateUser({ password }));
    await session(account.email, password);
    expect((await signIn(account.email, account.password)).code).toBe('invalid_credentials');
  });
});

test('after a reset in one browser, the other cannot refresh (AC-31)', async () => {
  const account = await newAccount(suite);
  const other = await session(account.email, account.password);
  const reset = await resetSession(suite, account.email);
  ok(await reset.client.auth.updateUser({ password: randomPassword() }));

  const refreshed = await other.client.auth.refreshSession();
  expect(Boolean(refreshed.error)).toBe(true);
  expect(Boolean(refreshed.data.session)).toBe(false);
});

// Recorded, not wanted (design 0003, section 4): "Secure password change" asks for a code
// only when the session is over 24 hours old. If this fails, "Require current password"
// has been turned on: check that the reset tests above still pass, then update this.
test('a new ordinary session can change the password without the current one', async () => {
  const account = await newAccount(suite);
  const { client } = await session(account.email, account.password);
  const { error } = await client.auth.updateUser({ password: randomPassword() });
  expect(error?.code).toBeUndefined();
});

test('a reset for an unknown email answers as if it worked (AC-28)', async () => {
  const { error } = await publicClient().auth.resetPasswordForEmail(suite.run.email(), {
    captchaToken: DUMMY_CAPTCHA_TOKEN,
  });
  expect(error?.code).toBeUndefined();
});
