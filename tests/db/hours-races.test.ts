// Two saves at once (design 0005, sections 4 and 11; AC-23, AC-30, AC-32). Connection A is
// the database connection, holding its save in an open transaction. B is the data API, on
// another connection, and must wait for A. These rows are really saved: each is checked to
// change no open time first, and the clean-up removes it.
import { setTimeout as wait } from 'node:timers/promises';
import { beforeAll, expect, test } from 'vitest';
import { rpc, sharedId } from './catalogue.ts';
import {
  addArgs,
  call,
  checkChangesNothing,
  commitStartedRule,
  harmless,
  HOURS_LOCK,
  plus,
  requireChangesNothing,
  requireNoTransaction,
  ruleCount,
  storedUsual,
  today,
  type Rule,
} from './hours.ts';
import { sharedSession, useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
let adminToken: string;
let ownerToken: string;
let now: string;

beforeAll(async () => {
  admin = await sharedId(suite.db, 'admin');
  adminToken = (await sharedSession('admin')).token;
  ownerToken = (await sharedSession('owner')).token;
  now = await today(suite.db);
});

/** Returns once someone is waiting for the hours lock. */
async function untilWaiting() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const { rows } = await suite.db.query(
      `select 1 from pg_locks
       where locktype = 'advisory' and classid = 0 and objid = $1 and not granted`,
      [HOURS_LOCK],
    );
    if (rows.length > 0) return;
    await wait(20);
  }
  throw new Error('The second save did not wait for the lock.');
}

/** A saves and holds the lock, B starts and waits, A commits, B answers. */
async function race<T>(first: () => Promise<unknown>, second: () => Promise<T>): Promise<T> {
  await requireNoTransaction(suite.db);
  await suite.db.query('begin');
  let answer: Promise<T> | undefined;
  try {
    await suite.db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: admin, role: 'authenticated' }),
    ]);
    await first();
    answer = second();
    await untilWaiting();
    await suite.db.query('commit');
  } catch (error) {
    await suite.db.query('rollback');
    await answer?.catch(() => {});
    throw error;
  }
  return answer;
}

const refused = (details: string) => ({
  status: 409,
  body: expect.objectContaining({ code: 'PT409', details }),
});

test('special hours for the same date at once: exactly one is saved (AC-23)', async () => {
  const date = plus(now, 700);
  const reason = suite.itemName('Race special');
  // B sends the same date with the same times, filled in by A before B starts.
  const rule: Rule = { type: 'special_hours', startsOn: date, endsOn: date, reason };
  try {
    const answer = await race(
      async () => {
        // The usual hours, read under the lock, so that the open times stay the same.
        await suite.db.query('select app.lock_hours()');
        const { opens, closes } = await storedUsual(suite.db);
        Object.assign(rule, { startTime: opens, endTime: closes });
        const { rows } = await suite.db.query(
          `select 1 from app.operating_hour_rules
           where starts_on <= $1 and (ends_on is null or ends_on >= $1)`,
          [date],
        );
        expect(rows, `Something already covers ${date}. This test needs a free date.`).toEqual([]);
        await requireChangesNothing(suite.db, admin, rule);
        await call(suite.db, 'add_hour_rule', addArgs(rule));
      },
      () => rpc('add_hour_rule', ownerToken, addArgs(rule)),
    );
    expect(answer).toEqual(refused('hours_overlap'));
    expect(await ruleCount(suite.db, reason)).toBe(1);
  } finally {
    const { rows } = await suite.db.query(
      'select id::int as id from app.operating_hour_rules where reason = $1',
      [reason],
    );
    for (const { id } of rows) {
      expect((await rpc('remove_hour_rule', adminToken, { p_id: id })).status).toBe(200);
    }
  }
});

test.each([
  ['another person is told', () => ownerToken, 409],
  ['the same person succeeds', () => adminToken, 200],
])('the same change ended at once: %s (AC-30)', async (_name, token, status) => {
  const { id } = await commitStartedRule(suite.db, admin, suite.itemName('Race end'));
  const answer = await race(
    () => call(suite.db, 'end_hour_rule', { p_id: id }),
    () => rpc('end_hour_rule', token(), { p_id: id }),
  );
  if (status === 409) expect(answer).toEqual(refused('stale'));
  else expect(answer.status).toBe(200);
  const { rows } = await suite.db.query(
    "select count(*)::int as n from app.hours_history where rule_id = $1 and action = 'update'",
    [id],
  );
  expect(rows[0].n).toBe(1);
});

test('a double click on Add makes one change (AC-32)', async () => {
  const rule = harmless(plus(now, 701), suite.itemName('Race double'));
  await checkChangesNothing(suite.db, admin, rule);
  const args = addArgs(rule);
  const answer = await race(
    () => call(suite.db, 'add_hour_rule', args),
    () => rpc('add_hour_rule', adminToken, args),
  );
  expect(answer.status).toBe(200);
  expect(await ruleCount(suite.db, rule.reason!)).toBe(1);
});

test('a wait of more than 3 seconds ends, and nothing is written', async () => {
  const rule = harmless(plus(now, 702), suite.itemName('Timeout'));
  await checkChangesNothing(suite.db, admin, rule);
  await suite.db.query('begin');
  try {
    await suite.db.query('select app.lock_hours()');
    const answer = await rpc('add_hour_rule', adminToken, addArgs(rule));
    expect(answer).toMatchObject({ status: 500, body: { code: '55P03' } });
  } finally {
    await suite.db.query('rollback');
  }
  expect(await ruleCount(suite.db, rule.reason!)).toBe(0);
});
