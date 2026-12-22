// The shared accounts script and the clean-up of test records (AC-55 to 57). Needs
// "npm run accounts:test" to have run. Role and active flag are written only inside a
// transaction that is rolled back.
import { beforeAll, expect, test } from 'vitest';
import {
  applySharedStates,
  createRun,
  ensureSharedSignIns,
  SHARED_ACCOUNTS,
  sharedEmail,
} from '../../scripts/lib/accounts.ts';
import { testAccountPassword } from '../../scripts/lib/test-password.ts';
import { requireSharedAccounts, useSuite } from './helpers.ts';

const suite = useSuite();
const emails = SHARED_ACCOUNTS.map((account) => sharedEmail(account.key));

beforeAll(() => requireSharedAccounts(suite.db));

/** ctid moves whenever a row is written, even to the same value. */
async function snapshot() {
  const { rows } = await suite.db.query(
    `select p.email, p.role, p.is_active, p.ctid::text as profile_row,
            c.ctid::text as customer_row, t.ctid::text as therapist_row
     from app.profiles p
     left join app.customers c on c.user_id = p.id
     left join app.therapists t on t.user_id = p.id
     where p.email = any($1) order by p.email`,
    [emails],
  );
  return rows;
}

test('running twice makes no duplicate and no second owner', async () => {
  const password = testAccountPassword();
  expect(await ensureSharedSignIns(suite.db, suite.admin, password)).toBe(0);
  expect(await ensureSharedSignIns(suite.db, suite.admin, password)).toBe(0);

  await suite.db.query('begin');
  try {
    await applySharedStates(suite.db);
    const first = await snapshot();
    await applySharedStates(suite.db);
    expect(await snapshot()).toEqual(first);
    expect(first).toHaveLength(SHARED_ACCOUNTS.length);

    for (const account of SHARED_ACCOUNTS) {
      const row = first.find((r) => r.email === sharedEmail(account.key))!;
      expect(row, account.key).toMatchObject({ role: account.role, is_active: account.active });
      // Staff have no customer record; only the therapist has a therapist record.
      expect(Boolean(row.customer_row), account.key).toBe(account.role === 'customer');
      expect(Boolean(row.therapist_row), account.key).toBe(account.role === 'therapist');
    }
    const owners = await suite.db.query("select 1 from app.profiles where role = 'super_admin'");
    expect(owners.rows).toHaveLength(1);
  } finally {
    await suite.db.query('rollback');
  }
});

test('the accounts a test makes are removed with their records (AC-57)', async () => {
  const run = createRun(suite.db, suite.admin);
  const made = [run.email(), run.email()];
  for (const email of made) {
    const { error } = await suite.admin.auth.admin.createUser({ email, email_confirm: true });
    expect(error?.code).toBeUndefined();
  }
  const { rows: ids } = await suite.db.query('select id from app.profiles where email = any($1)', [
    made,
  ]);
  expect(ids).toHaveLength(2);

  await run.cleanUp();

  const { rows } = await suite.db.query(
    `select id from auth.users where email = any($1)
     union all select id from app.profiles where email = any($1)
     union all select user_id from app.customers where user_id = any($2)`,
    [made, ids.map((row) => row.id)],
  );
  expect(rows).toEqual([]);
});
