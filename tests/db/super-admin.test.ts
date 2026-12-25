// The one-time super admin step (AC-46 to 48). Every change is rolled back: the owner is
// moved aside only inside a transaction that is never committed.
import { beforeAll, describe, expect, test } from 'vitest';
import { sharedEmail } from '../../scripts/lib/accounts.ts';
import { promoteToSuperAdmin, superAdminStep } from '../../scripts/lib/super-admin.ts';
import {
  newAccount,
  profile,
  requireSharedAccounts,
  useSuite,
  type Account,
} from './helpers.ts';

const suite = useSuite();

let verified: Account;
let second: Account;
let unverified: Account;

beforeAll(async () => {
  await requireSharedAccounts(suite.db);
  verified = await newAccount(suite);
  second = await newAccount(suite);
  unverified = await newAccount(suite, { verified: false });
});

const count = async (sql: string, values: unknown[] = []) =>
  (await suite.db.query(sql, values)).rows.length;

async function withoutOwner(work: () => Promise<void>) {
  await suite.db.query('begin');
  try {
    await suite.db.query("update app.profiles set role = 'admin' where role = 'super_admin'");
    await work();
  } finally {
    await suite.db.query('rollback');
  }
}

test('a verified account becomes the owner and loses its customer record (AC-46)', async () => {
  await withoutOwner(async () => {
    expect(await promoteToSuperAdmin(suite.db, verified.email.toUpperCase())).toBe(1);
    expect((await profile(suite.db, verified.id)).role).toBe('super_admin');
    expect(await count('select 1 from app.customers where user_id = $1', [verified.id])).toBe(0);
  });
  expect((await profile(suite.db, verified.id)).role).toBe('customer');
});

test('an unverified or unknown email changes nothing (AC-47)', async () => {
  await withoutOwner(async () => {
    expect(await promoteToSuperAdmin(suite.db, unverified.email)).toBe(0);
    expect(await promoteToSuperAdmin(suite.db, 'nobody@casa-test.invalid')).toBe(0);
    expect(await count("select 1 from app.profiles where role = 'super_admin'")).toBe(0);
  });
  for (const email of [unverified.email, 'nobody@casa-test.invalid']) {
    expect((await superAdminStep(suite.db, email)).message).toBe('0 accounts changed.');
  }
});

describe('a second owner (AC-48)', () => {
  test('is refused by the database', async () => {
    await withoutOwner(async () => {
      expect(await promoteToSuperAdmin(suite.db, verified.email)).toBe(1);
      await expect(promoteToSuperAdmin(suite.db, second.email)).rejects.toMatchObject({
        code: '23505',
        constraint: 'profiles_one_super_admin',
      });
    });
  });

  test('is refused by the step, which changes nothing', async () => {
    expect(await superAdminStep(suite.db, second.email)).toEqual({
      changed: false,
      message: 'There is already an owner account.',
    });
    expect((await profile(suite.db, second.id)).role).toBe('customer');
    expect((await profile(suite.db, verified.id)).role).toBe('customer');
    expect(
      await count("select 1 from app.profiles where role = 'super_admin' and email = $1", [
        sharedEmail('owner'),
      ]),
    ).toBe(1);
  });
});
