// One database test run or trial at a time on the shared casa-test (design 0003,
// section 11). An advisory lock belongs to the session, so it needs the session pooler
// (port 5432, which the guard requires), and it is freed if the connection drops.
import { setTimeout as wait } from 'node:timers/promises';
import type { Queryable } from './queryable.ts';
import { Failed } from './safe.ts';

const LOCK = 724_011;

export async function takeRunLock(db: Queryable, tries = 30, pauseMs = 2000): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    const { rows } = await db.query('select pg_try_advisory_lock($1) as locked', [LOCK]);
    if (rows[0]?.locked === true) return;
    if (attempt >= tries) {
      throw new Failed('Another database test run is using casa-test. Try again when it ends.');
    }
    await wait(pauseMs);
  }
}

export async function freeRunLock(db: Queryable): Promise<void> {
  await db.query('select pg_advisory_unlock($1)', [LOCK]);
}
