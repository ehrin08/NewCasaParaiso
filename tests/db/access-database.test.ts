// The role check and direct table access, as the database roles themselves (AC-8, AC-10).
import { beforeAll, describe, expect, test } from 'vitest';
import { asRole, newAccount, refusal, useSuite, type Account } from './helpers.ts';

const suite = useSuite();

let customer: Account;
let other: Account;
let unverified: Account;
let inactive: Account;
let noProfile: Account;

beforeAll(async () => {
  customer = await newAccount(suite, { data: { name: 'Own Name' } });
  other = await newAccount(suite, { data: { name: 'Another Name' } });
  unverified = await newAccount(suite, { verified: false });
  inactive = await newAccount(suite);
  noProfile = await newAccount(suite);
  // Accounts of this run only.
  await suite.db.query('update app.profiles set is_active = false where id = $1', [inactive.id]);
  await suite.db.query('delete from app.customers where user_id = $1', [noProfile.id]);
  await suite.db.query('delete from app.profiles where id = $1', [noProfile.id]);
});

const forbidden = { code: 'PT403', detail: 'forbidden' };

describe('require_role', () => {
  test('lets a listed role through, so the refusals below mean something', async () => {
    const answer = await refusal(suite.db, 'postgres', customer.id, "select app.require_role('customer')");
    expect(answer).toBe('allowed');
  });

  test.each([
    ['a null list', 'null::text[]'],
    ['an empty list', "'{}'::text[]"],
    ['a list holding only null', 'array[null]::text[]'],
    ['another role', "array['admin']"],
  ])('refuses %s', async (_name, list) => {
    const sql = `select app.require_role(variadic ${list})`;
    expect(await refusal(suite.db, 'postgres', customer.id, sql)).toEqual(forbidden);
  });

  test('nobody may call it through a request role', async () => {
    const sql = "select app.require_role('customer')";
    for (const role of ['anon', 'authenticated', 'service_role'] as const) {
      expect(await refusal(suite.db, role, customer.id, sql)).toMatchObject({ code: '42501' });
    }
  });
});

describe('get_me', () => {
  const sql = 'select api.get_me()';

  test.each(['customer', 'other'])('%s gets only their own details', async (which) => {
    const account = which === 'customer' ? customer : other;
    const { rows } = await asRole(suite.db, 'authenticated', account.id, () =>
      suite.db.query('select api.get_me() as me'),
    );
    expect(rows[0].me).toEqual({
      name: which === 'customer' ? 'Own Name' : 'Another Name',
      role: 'customer',
    });
  });

  test('refuses an unverified, an inactive and a profile-less account, each with its reason', async () => {
    const answer = (id: string | null) => refusal(suite.db, 'authenticated', id, sql);
    expect(await answer(unverified.id)).toEqual({ code: 'PT403', detail: 'email_unverified' });
    expect(await answer(inactive.id)).toEqual({ code: 'PT403', detail: 'account_inactive' });
    expect(await answer(noProfile.id)).toEqual({ code: 'PT403', detail: 'no_profile' });
    expect(await answer(null)).toEqual({ code: 'PT401', detail: 'unauthenticated' });
  });

  test('anon and service_role may not run it', async () => {
    for (const role of ['anon', 'service_role'] as const) {
      expect(await refusal(suite.db, role, customer.id, sql)).toMatchObject({ code: '42501' });
    }
  });
});

describe('the tables refuse every request role', () => {
  const statements = ['profiles', 'customers', 'therapists'].flatMap((table) => {
    const column = table === 'profiles' ? 'id' : 'user_id';
    const none = `where ${column} = '00000000-0000-0000-0000-000000000000'`;
    return [
      `select * from app.${table}`,
      `insert into app.${table} default values`,
      `update app.${table} set updated_at = now() ${none}`,
      `delete from app.${table} ${none}`,
    ];
  });

  test.each(['anon', 'authenticated', 'service_role'] as const)('%s', async (role) => {
    for (const sql of statements) {
      expect(await refusal(suite.db, role, customer.id, sql), sql).toMatchObject({ code: '42501' });
    }
  });
});
