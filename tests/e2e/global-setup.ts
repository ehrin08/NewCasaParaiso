// Once per run (decision 0003, section 11): the guard, a build that really is for
// casa-test, the shared run lock, and the shared accounts. Afterwards it removes whatever
// this run's accounts left behind.
import { readFileSync } from 'node:fs';
import {
  adminClient,
  removeById,
  removeLeftovers,
  SHARED_ACCOUNTS,
  sharedEmail,
} from '../../scripts/lib/accounts.ts';
import { assertCasaTest } from '../../scripts/lib/guard.ts';
import { freeRunLock, takeRunLock } from '../../scripts/lib/run-lock.ts';
import { Failed } from '../../scripts/lib/safe.ts';
import { testAccountPassword } from '../../scripts/lib/test-password.ts';
import { parseSupabaseOrigin } from '../../shared/security-headers.ts';
import { newRunId, openDb, reach, RUN_ID } from './casa-test.ts';

export default async function globalSetup() {
  const { url } = assertCasaTest();
  testAccountPassword();
  // The built pages may talk to casa-test only, or a test password would go elsewhere.
  const headers = readFileSync(new URL('../../dist/client/_headers', import.meta.url), 'utf8');
  if (!headers.includes(`connect-src 'self' ${parseSupabaseOrigin(url)};`)) {
    throw new Failed('The build in dist is not for casa-test.');
  }

  const admin = adminClient();
  // The lock lives as long as this connection.
  const db = await openDb();
  await takeRunLock(db);
  await reach('removing old leftovers', () => removeLeftovers(db, admin));

  const { rows } = await reach('reading the shared accounts', () =>
    db.query('select email, role, is_active from app.profiles where email = any($1)', [
      SHARED_ACCOUNTS.map((account) => sharedEmail(account.key)),
    ]),
  );
  const ready = SHARED_ACCOUNTS.every((account) =>
    rows.some(
      (row) =>
        row.email === sharedEmail(account.key) &&
        row.role === account.role &&
        row.is_active === account.active,
    ),
  );
  if (!ready) throw new Failed('Run "npm run accounts:test" first: the shared accounts are not ready.');

  const run = newRunId();
  process.env[RUN_ID] = run;

  return async () => {
    // Each test removes its own. This catches a test that was stopped before it could.
    const cleaner = await openDb();
    try {
      const left = await reach('looking for leftovers', () =>
        cleaner.query('select id from auth.users where email like $1', [`t-${run}%`]),
      );
      for (const { id } of left.rows) {
        await reach('removing a leftover', () => removeById(cleaner, admin, String(id), true));
      }
    } finally {
      await cleaner.end();
      await freeRunLock(db).catch(() => {});
      await db.end().catch(() => {});
    }
  };
}
