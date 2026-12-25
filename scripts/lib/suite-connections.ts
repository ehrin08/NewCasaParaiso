// The database tests have two connections. The tests get one. A private one holds the run
// lock and does all clean-up. A test that times out is not stopped: its transaction, meant
// to be rolled back, is still open. So nothing that may commit is ever sent on the tests'
// connection by someone else. It is ended, and the server rolls back what was open.
import { setTimeout as wait } from 'node:timers/promises';
import type { Queryable } from './queryable.ts';

/**
 * True when a transaction is open on this connection. A savepoint is refused outside one,
 * and unlike begin, commit or rollback, asking changes nothing.
 */
export async function inTransaction(db: Pick<Queryable, 'query'>): Promise<boolean> {
  try {
    await db.query('savepoint casa_probe');
  } catch (error) {
    const { code } = error as { code?: unknown };
    if (code === '25P01') return false; // no transaction
    if (code === '25P02') return true; // open, and failed
    throw error;
  }
  await db.query('release savepoint casa_probe');
  return true;
}

/** Ends the connection once. A second end() of a pg client never resolves. */
export function closeOnce(db: { end(): Promise<unknown> }): () => Promise<void> {
  let ending: Promise<void> | undefined;
  return () => (ending ??= db.end().then(() => {}));
}

/**
 * After each test. A test that timed out is still running, and one that left a transaction
 * open would share it with the next test. Either way the connection is ended, so the tests
 * that follow in the file fail instead of writing.
 */
export async function dropIfAbandoned(
  db: Pick<Queryable, 'query'>,
  close: () => Promise<void>,
  timedOut: boolean,
  patienceMs = 10_000,
): Promise<void> {
  if (!timedOut) {
    const open = await Promise.race([
      inTransaction(db).catch(() => true),
      // No answer: something is still running on it.
      wait(patienceMs, true, { ref: false }),
    ]);
    if (!open) return;
  }
  await close();
}

export interface Closing {
  closeTest: () => Promise<void>;
  /** In order, each on the private connection. One that fails does not stop the next. */
  cleanUps: (() => Promise<unknown>)[];
  keeper: () => Promise<unknown>;
}

/** The end of a file: the tests' connection goes first, then the clean-up. */
export async function closeSuite({ closeTest, cleanUps, keeper }: Closing): Promise<void> {
  // If it cannot be ended, its transaction is still never committed from here.
  await closeTest().catch(() => {});
  const failures: unknown[] = [];
  for (const cleanUp of cleanUps) {
    try {
      await cleanUp();
    } catch (error) {
      failures.push(error);
    }
  }
  await keeper();
  if (failures.length > 0) throw failures[0];
}
