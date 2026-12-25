// What the browser tests share with casa-test from Node: the connection and retries for a
// dropped one. Nothing here prints an email, password or token.
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { connect } from '../../scripts/lib/db.ts';
import { Failed, reason } from '../../scripts/lib/safe.ts';

/** Set by the global set-up; every account of this run has an address starting with it. */
export const RUN_ID = 'CASA_E2E_RUN';

export const newRunId = () => `e2e${randomBytes(4).toString('hex')}`;

export type Db = Awaited<ReturnType<typeof connect>>;

/** A failure of the network, as opposed to an answer we did not want. */
export function isDropped(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { name, code, status, message } = error as Record<string, unknown>;
  return (
    name === 'AuthRetryableFetchError' ||
    status === 0 ||
    /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ENETUNREACH)$/.test(String(code)) ||
    /fetch failed|timeout expired|Connection terminated/i.test(String(message))
  );
}

/**
 * Runs a call that is safe to repeat. A dropped connection is tried again, and says so if
 * it keeps dropping. Also reads the `error` that Supabase returns instead of throwing.
 */
export async function reach<T>(what: string, call: () => PromiseLike<T>, tries = 5): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    let error: unknown;
    try {
      const result = await call();
      error = (result as { error?: unknown } | null | undefined)?.error;
      if (!error) return result;
    } catch (thrown) {
      error = thrown;
    }
    if (!isDropped(error)) throw new Failed(`${what}: ${reason(error)}`);
    if (attempt >= tries) throw new Failed(`connection dropped (${what}, ${tries} tries)`);
    await wait(2000);
  }
}

export function openDb(): Promise<Db> {
  return reach('database connection', async () => {
    const db = await connect();
    // A connection lost while idle must not end the run; the next query reports it.
    db.on('error', () => {});
    return db;
  });
}
