// npm run accounts:test: the seven made-up accounts on casa-test (AC-55, AC-56).
// Safe to run again. Design 0003, section 10.
import {
  adminClient,
  applySharedStates,
  ensureSharedSignIns,
  SHARED_ACCOUNTS,
} from './lib/accounts.ts';
import { connect, connectionConfig } from './lib/db.ts';
import { assertCasaTest } from './lib/guard.ts';
import { freeRunLock, takeRunLock } from './lib/run-lock.ts';
import { reason } from './lib/safe.ts';
import { testAccountPassword } from './lib/test-password.ts';

async function main() {
  assertCasaTest();
  const password = testAccountPassword();
  const admin = adminClient();
  connectionConfig(); // a missing certificate is reported before anything is tried

  const db = await connect();
  try {
    await takeRunLock(db);
    const made = await ensureSharedSignIns(db, admin, password);
    await db.query('begin');
    try {
      await applySharedStates(db);
      await db.query('commit');
    } catch (error) {
      await db.query('rollback');
      throw error;
    }
    await freeRunLock(db);
    console.log(`${SHARED_ACCOUNTS.length} test accounts are ready (${made} new).`);
  } finally {
    await db.end();
  }
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(`The test accounts were not set up: ${reason(error)}`);
    process.exitCode = 1;
  }
}
