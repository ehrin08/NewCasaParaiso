// What the opening hours database tests share (design 0005, section 11). Importing this
// touches nothing. casa-test holds the spa's real hours, so there are two ways to write:
//  - inside `rolledBack`, which never commits, so nothing is left even after a crash;
//  - really, only as rows that change no open time (`requireChangesNothing`), with a reason
//    from suite.itemName, which the clean-up removes.
// The usual hours row is never really saved.
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import type { DatedChangeType, OpeningDays, OpeningHours } from '../../shared/api.ts';
import { inTransaction } from '../../scripts/lib/suite-connections.ts';
import { asAdmin, attempt, type Db } from './catalogue.ts';

/** The lock all four saving functions take. */
export const HOURS_LOCK = 724_013;

export interface Rule {
  type: DatedChangeType;
  startsOn: string;
  endsOn: string | null;
  startTime?: string | null;
  endTime?: string | null;
  reason?: string;
}

export interface AddArgs {
  p_request_key: string | null;
  p_type: string | null;
  p_starts_on: string | null;
  p_ends_on: string | null;
  p_start_time: string | null;
  p_end_time: string | null;
  p_reason: string | null;
}

export interface UsualArgs {
  p_version: number | null;
  p_opens_at: string | null;
  p_closes_at: string | null;
  p_turnaround_minutes: number | null;
}

export const newChange = (startsOn: string, over: Partial<AddArgs> = {}): AddArgs => ({
  p_request_key: randomUUID(),
  p_type: 'closed',
  p_starts_on: startsOn,
  p_ends_on: startsOn,
  p_start_time: null,
  p_end_time: null,
  p_reason: 'Test reason',
  ...over,
});

const list = (values: unknown[]) => values.map((_, i) => `$${i + 1}`).join(', ');

/** `[sql, values]` for one of the seven functions, parameters in their order. */
export const callSql = (
  name: string,
  args: object = {},
  schema: 'app' | 'api' = 'app',
): [string, unknown[]] => {
  const values = Object.values(args);
  return [`select ${schema}.${name}(${list(values)}) as item`, values];
};

export async function call<T = OpeningHours>(db: Db, name: string, args: object = {}): Promise<T> {
  const [sql, values] = callSql(name, args);
  return (await db.query(sql, values)).rows[0].item as T;
}

export const tryCall = (db: Db, name: string, args: object = {}) =>
  attempt(db, ...callSql(name, args));

export const getHours = (db: Db) => call(db, 'get_opening_hours');
export const getDays = (db: Db, month: string) =>
  call<OpeningDays>(db, 'get_opening_days', { p_month: `${month}-01` });

export const refused = (code: string, detail: string) => ({ code, detail });
export const conflict = (detail: string) => refused('PT409', detail);
export const wrongDate = (detail: string) => refused('PT422', detail);

export async function today(db: Db): Promise<string> {
  const { rows } = await db.query('select app.manila_today()::text as day');
  return rows[0].day as string;
}

/** Calendar arithmetic on "2027-01-01", with no time zone. */
export function plus(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + days)).toISOString().slice(0, 10);
}

/**
 * Sends the statements in one text, after a guard that makes the transaction impossible to
 * commit: two equal rows under a unique constraint that is only checked at commit, which is
 * then refused with 23505. Never use `set constraints` here. Each statement that writes must
 * end with `where exists (select 1 from pg_temp.casa_never_commit)`, so that it does
 * nothing without the guard.
 */
export async function neverCommit(db: Db, ...statements: string[]) {
  if (!(await inTransaction(db))) throw new Error('Only inside a transaction.');
  await db.query(
    [
      `create temp table casa_never_commit (id integer unique deferrable initially deferred)
         on commit drop`,
      'insert into pg_temp.casa_never_commit values (1), (1)',
      ...statements,
    ].join(';\n'),
  );
}

/**
 * Inside a transaction that cannot be committed, and nowhere else: takes the changes out of
 * sight and sets the starting hours, so that real closures and edited hours cannot alter
 * what a test expects.
 */
export const blankSlate = (db: Db) =>
  neverCommit(
    db,
    'select app.lock_hours()',
    `delete from app.operating_hour_rules
       where exists (select 1 from pg_temp.casa_never_commit)`,
    `update app.settings set opens_at = '13:00', closes_at = '23:00', turnaround_minutes = 15
       where exists (select 1 from pg_temp.casa_never_commit)`,
  );

/**
 * Before a `begin` that leads to a commit or a rollback of its own: inside an open
 * transaction the `begin` only warns, and what follows would end the outer one.
 */
export async function requireNoTransaction(db: Db) {
  if (await inTransaction(db)) throw new Error('A transaction is already open.');
}

/** As asAdmin, on a blank slate. Always rolled back. */
export const rolledBack = <T>(db: Db, userId: string, work: () => Promise<T>) =>
  asAdmin(db, userId, async () => {
    await blankSlate(db);
    return work();
  });

/** A change written straight into the table, so that it may start in the past. */
export async function insertRule(db: Db, createdBy: string, rule: Rule): Promise<number> {
  const { rows } = await db.query(
    `insert into app.operating_hour_rules
       (request_key, type, starts_on, ends_on, start_time, end_time, reason, created_by)
     values (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7) returning id::int as id`,
    [
      rule.type,
      rule.startsOn,
      rule.endsOn,
      rule.startTime ?? null,
      rule.endTime ?? null,
      rule.reason ?? 'Test reason',
      createdBy,
    ],
  );
  return rows[0].id as number;
}

export interface Day {
  day: string;
  state: string;
  /** "13:00-23:00" for each open piece. */
  open: string[];
  reasons: string[];
}

/** app.open_days with the times as Manila text, to compare at a glance. */
export async function openDays(db: Db, from: string, to: string = from): Promise<Day[]> {
  const { rows } = await db.query(
    `select o.day::text as day, o.state, o.reasons,
            array(
              select to_char(lower(w) at time zone 'Asia/Manila', 'HH24:MI') || '-' ||
                     case when (upper(w) at time zone 'Asia/Manila')::date > o.day then '24:00'
                          else to_char(upper(w) at time zone 'Asia/Manila', 'HH24:MI') end
              from unnest(o.hours) as w order by w) as open
     from app.open_days($1, $2) o order by o.day`,
    [from, to],
  );
  return rows as Day[];
}

/**
 * Before a change is really saved: it must leave every one of its dates exactly as open as
 * before. Tried and undone inside the open transaction; throws otherwise.
 */
export async function requireChangesNothing(db: Db, createdBy: string, rule: Rule) {
  if (!(await inTransaction(db))) throw new Error('Only inside a transaction.');
  const to = rule.endsOn ?? rule.startsOn;
  const hours = async () => (await openDays(db, rule.startsOn, to)).map((d) => [d.day, d.open]);
  const before = await hours();
  await db.query('savepoint casa_check');
  await insertRule(db, createdBy, rule);
  const after = await hours();
  await db.query('rollback to savepoint casa_check');
  expect(after, 'This change would alter the real open times. Nothing was saved.').toEqual(before);
}

/** The same in a transaction of its own, which is rolled back. */
export async function checkChangesNothing(db: Db, createdBy: string, rule: Rule) {
  await requireNoTransaction(db);
  await db.query('begin');
  try {
    await requireChangesNothing(db, createdBy, rule);
  } finally {
    await db.query('rollback');
  }
}

/** A part-day closure from midnight to half past, while the spa is shut. */
export const harmless = (startsOn: string, reason: string): Rule => ({
  type: 'partial_closure',
  startsOn,
  endsOn: startsOn,
  startTime: '00:00',
  endTime: '00:30',
  reason,
});

/** The same as the parameters of add_hour_rule. */
export const addArgs = (rule: Rule): AddArgs =>
  newChange(rule.startsOn, {
    p_type: rule.type,
    p_ends_on: rule.endsOn,
    p_start_time: rule.startTime ?? null,
    p_end_time: rule.endTime ?? null,
    p_reason: rule.reason ?? 'Test reason',
  });

/**
 * A committed change that started yesterday and whose last day is today, never open-ended.
 * The hours lock is held from the check to the commit, so the hours cannot move between.
 */
export async function commitStartedRule(db: Db, createdBy: string, reason: string) {
  const day = await today(db);
  const rule: Rule = { ...harmless(plus(day, -1), reason), endsOn: day };
  await requireNoTransaction(db);
  await db.query('begin');
  try {
    await db.query('select app.lock_hours()');
    await requireChangesNothing(db, createdBy, rule);
    const id = await insertRule(db, createdBy, rule);
    await db.query('commit');
    return { id, today: day };
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
}

export async function storedUsual(db: Db) {
  const { rows } = await db.query(
    `select version, left(opens_at::text, 5) as opens, left(closes_at::text, 5) as closes,
            turnaround_minutes as gap
     from app.settings where id = 1`,
  );
  return rows[0] as { version: number; opens: string; closes: string; gap: number };
}

export async function ruleCount(db: Db, reason: string): Promise<number> {
  const { rows } = await db.query(
    'select count(*)::int as count from app.operating_hour_rules where reason = $1',
    [reason],
  );
  return rows[0].count as number;
}
