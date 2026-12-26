// The opening hours on casa-test (design 0005, section 11): removes the dated changes that
// tests really saved, with their history, and reads the spa's real hours so that a run can
// show it left them alone. The settings row is never removed or changed here. These tests
// connect as the owner of the tables, which can delete history; the app cannot.
import type { Which } from './catalogue-cleanup.ts';
import type { Queryable } from './queryable.ts';
import { Failed } from './safe.ts';
import { inTransaction } from './suite-connections.ts';

/** The reason of any change a test made: `t-<run>-<n> ...`. A Postgres pattern too. */
export const TEST_REASON = '^t-[0-9a-f]{10}-[0-9]+( |$)';

async function exists(db: Queryable, table: string): Promise<boolean> {
  const { rows } = await db.query('select to_regclass($1) is not null as present', [table]);
  return rows[0]?.present === true;
}

/**
 * This run's own changes, made since it started, or (without `run`) every change that
 * tests made before it started. Returns how many changes, removed ones included.
 */
export async function removeTestHours(db: Queryable, { startedAt, run }: Which): Promise<number> {
  if (run !== undefined && !/^[0-9a-f]{10}$/.test(run)) throw new Failed('That is not a run id.');
  // As in catalogue-cleanup.ts: the commit below must not commit anyone else's work.
  if (await inTransaction(db)) {
    throw new Failed('A transaction is already open on this connection. Nothing was removed.');
  }
  // Before the migrations are pushed there is nothing to remove.
  if (!(await exists(db, 'app.operating_hour_rules'))) return 0;

  const pattern = run === undefined ? TEST_REASON : `^t-${run}-[0-9]+( |$)`;
  const compare = run === undefined ? '<' : '>=';
  const ofChange = `reason ~ $1 and created_at ${compare} $2`;
  // A history row holds the whole change, so it still knows one that a test removed.
  const ofHistory = `details ->> 'reason' ~ $1
    and (details ->> 'created_at')::timestamptz ${compare} $2`;

  await db.query('begin');
  try {
    await db.query('select app.lock_hours()');
    const changes = (
      await db.query(`select id from app.operating_hour_rules where ${ofChange}`, [
        pattern,
        startedAt,
      ])
    ).rows.map((row) => String(row.id));
    const logged = (
      await db.query(`select id, rule_id from app.hours_history where ${ofHistory}`, [
        pattern,
        startedAt,
      ])
    ).rows;
    const history = logged.map((row) => String(row.id));
    const all = [...new Set([...changes, ...logged.map((row) => String(row.rule_id))])];

    const { rows: others } = await db.query(
      `select 1 from (
         select created_by::text as who from app.operating_hour_rules where id = any($1::bigint[])
         union all
         select details ->> 'created_by' from app.hours_history
         where rule_id = any($2::bigint[]) or id = any($3::bigint[])
       ) as made
       left join app.profiles p on p.id::text = made.who
       where p.email is null or p.email not like '%@casa-test.invalid'`,
      [changes, all, history],
    );
    if (others.length > 0) {
      throw new Failed(
        'A change with a test reason was not made by a test account. Nothing was removed: ' +
          'a person must look.',
      );
    }

    // The changes first: the delete adds history rows, which must go too.
    await db.query('delete from app.operating_hour_rules where id = any($1::bigint[])', [changes]);
    await db.query(
      'delete from app.hours_history where rule_id = any($1::bigint[]) or id = any($2::bigint[])',
      [all, history],
    );
    const { rows: left } = await db.query(
      `select 1 from app.operating_hour_rules where id = any($3::bigint[]) or (${ofChange})
       union all
       select 1 from app.hours_history where rule_id = any($3::bigint[]) or (${ofHistory})`,
      [pattern, startedAt, all],
    );
    if (left.length > 0) {
      throw new Failed('Test changes were still there after removing them. Nothing was removed.');
    }
    await db.query('commit');
    return all.length;
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
}

/** Everything about the spa's hours that no test made. */
export interface RealHours {
  settings: string[];
  rules: string[];
  history: string[];
}

const REAL_ROWS: Record<keyof RealHours, string> = {
  settings: 'select to_jsonb(t)::text as row from app.settings t order by t.id',
  rules: `select to_jsonb(t)::text as row from app.operating_hour_rules t
    where t.reason !~ '${TEST_REASON}' order by t.id`,
  // Rows of the usual hours have no reason.
  history: `select to_jsonb(t)::text as row from app.hours_history t
    where coalesce(t.details ->> 'reason' !~ '${TEST_REASON}', true) order by t.id`,
};

/** Reads only. Empty before the migrations are pushed. */
export async function realHours(db: Queryable): Promise<RealHours> {
  const hours: RealHours = { settings: [], rules: [], history: [] };
  if (!(await exists(db, 'app.settings'))) return hours;
  for (const [part, sql] of Object.entries(REAL_ROWS) as [keyof RealHours, string][]) {
    hours[part] = (await db.query(sql)).rows.map((row) => String(row.row));
  }
  return hours;
}

export function assertSameHours(before: RealHours, after: RealHours): void {
  const changed = (Object.keys(REAL_ROWS) as (keyof RealHours)[]).filter(
    (part) => JSON.stringify(before[part]) !== JSON.stringify(after[part]),
  );
  if (changed.length > 0) {
    throw new Failed(
      `THE REAL HOURS ON casa-test CHANGED DURING THE TESTS (${changed.join(', ')}). ` +
        'A person must compare them, and ask whether someone edited them during the run.',
    );
  }
}
