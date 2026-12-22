// The two triggers on sign-ins, and sign-up with an email in use (AC-14 to 16).
import { describe, expect, test } from 'vitest';
import { DUMMY_CAPTCHA_TOKEN, publicClient, randomPassword } from '../../scripts/lib/accounts.ts';
import { newAccount, ok, profile, session, useSuite } from './helpers.ts';

const suite = useSuite();

/** The real sign-up path, without its email. */
async function signUp(email: string, data: Record<string, unknown>) {
  const { data: made } = ok(
    await suite.admin.auth.admin.generateLink({
      type: 'signup',
      email,
      password: randomPassword(),
      options: { data },
    }),
  );
  return made.user!.id;
}

async function customers(userId: string) {
  const { rows } = await suite.db.query(
    'select customer_code from app.customers where user_id = $1',
    [userId],
  );
  return rows.map((row) => row.customer_code as string);
}

describe('a new sign-up', () => {
  test('capitals are saved in lower case, as a customer with one record and a code', async () => {
    const email = suite.run.email();
    const id = await signUp(email.toUpperCase(), { name: 'Ana Test', phone: '0917 000 0000' });
    expect(await profile(suite.db, id)).toEqual({
      name: 'Ana Test',
      email,
      phone: '0917 000 0000',
      role: 'customer',
      is_active: true,
    });
    const codes = await customers(id);
    expect(codes).toHaveLength(1);
    expect(codes[0]).toMatch(/^CP-[0-9A-F]{8}$/);
    const second = await signUp(suite.run.email(), { name: 'Ben Test' });
    expect(await customers(second)).not.toEqual(codes);
  });

  test.each(['admin', 'super_admin'])('asking for the role %s still makes a customer', async (role) => {
    const id = await signUp(suite.run.email(), { name: 'Role Asker', role });
    expect((await profile(suite.db, id)).role).toBe('customer');
    expect(await customers(id)).toHaveLength(1);
  });

  test('control characters become spaces and the ends are trimmed', async () => {
    const data = { name: '  Ana\t\nCruz\u0007 ', phone: ' 0917\r\n1234 ' };
    const { id } = await newAccount(suite, { data });
    expect(await profile(suite.db, id)).toMatchObject({ name: 'Ana Cruz', phone: '0917 1234' });
  });

  test('a long name is cut at 255 and a long phone is left empty', async () => {
    const data = { name: 'n'.repeat(300), phone: '1'.repeat(31) };
    const { id } = await newAccount(suite, { data });
    expect(await profile(suite.db, id)).toMatchObject({ name: 'n'.repeat(255), phone: null });
  });

  test('a phone of exactly 30 is kept', async () => {
    const { id } = await newAccount(suite, { data: { phone: '1'.repeat(30) } });
    expect((await profile(suite.db, id)).phone).toBe('1'.repeat(30));
  });

  test.each([{}, { name: ' \n ' }])('with no usable name (%j) the email name is used', async (data) => {
    const { id, email } = await newAccount(suite, { data });
    expect((await profile(suite.db, id)).name).toBe(email.split('@')[0]);
  });
});

test('a changed sign-in email is copied to the profile', async () => {
  const { id } = await newAccount(suite);
  const changed = suite.run.email();
  ok(await suite.admin.auth.admin.updateUserById(id, { email: changed, email_confirm: true }));
  expect((await profile(suite.db, id)).email).toBe(changed);
});

test('signing up again with a verified email changes nothing (AC-16)', async () => {
  // Sends no email: design 0003, section 6.
  const account = await newAccount(suite, { data: { name: 'First Name', phone: '111' } });
  const before = await profile(suite.db, account.id);

  const { data, error } = await publicClient().auth.signUp({
    email: account.email,
    password: randomPassword(),
    options: {
      data: { name: 'Stranger', phone: '999', role: 'admin' },
      captchaToken: DUMMY_CAPTCHA_TOKEN,
    },
  });
  expect(error?.code).toBeUndefined();
  expect(Boolean(data.session)).toBe(false);
  expect(data.user?.identities).toEqual([]);

  expect(await profile(suite.db, account.id)).toEqual(before);
  await session(account.email, account.password); // the first password still works
});
