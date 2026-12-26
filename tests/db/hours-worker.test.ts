// The opening hours through our own Worker against casa-test (design 0005, section 7): the
// database's answers and refusals arrive as the API's own. The usual hours are only sent
// with a version that is never current. Saved changes alter no open time and are removed.
import { beforeAll, expect, test } from 'vitest';
import type { OpeningDays, OpeningHours, PartClosureCheck } from '../../shared/api.ts';
import { sharedId } from './catalogue.ts';
import {
  checkChangesNothing,
  commitStartedRule,
  harmless,
  plus,
  ruleCount,
  storedUsual,
  today,
  type Rule,
} from './hours.ts';
import { api, sharedSession, useSuite } from './helpers.ts';

const suite = useSuite();

let adminId: string;
let admin: string;
let owner: string;
let reception: string;
let now: string;

beforeAll(async () => {
  adminId = await sharedId(suite.db, 'admin');
  admin = (await sharedSession('admin')).token;
  owner = (await sharedSession('owner')).token;
  reception = (await sharedSession('reception')).token;
  now = await today(suite.db);
});

const BASE = '/api/admin/hours';
const get = (path: string, token: string | undefined = admin) => api(`${BASE}${path}`, token);
const post = (path: string, body: unknown, token = admin) =>
  api(`${BASE}${path}`, token, { method: 'POST', body });
const putUsual = async (token = admin) => {
  const { opens, closes, gap } = await storedUsual(suite.db);
  return api(`${BASE}/usual`, token, {
    method: 'PUT',
    body: {
      version: 2147483647,
      opensAt: opens,
      closesAt: closes,
      cleaningGapMinutes: gap,
    },
  });
};
const body = (rule: Rule, requestKey: string = crypto.randomUUID()) => ({
  requestKey,
  type: rule.type,
  startsOn: rule.startsOn,
  endsOn: rule.endsOn,
  startTime: rule.startTime ?? null,
  endTime: rule.endTime ?? null,
  reason: rule.reason,
});
const refused = (status: number, code: string, more: object = {}) => ({
  status,
  body: { error: expect.objectContaining({ code, ...more }) },
});

const START = /^([01]\d|2[0-3]):(00|30)$/;
const END = /^(([01]\d|2[0-3]):(00|30)|24:00)$/;

test('the three reads answer 200, with times as HH:MM', async () => {
  const stored = await storedUsual(suite.db);
  const hours = await get('');
  expect(hours).toMatchObject({
    status: 200,
    body: {
      today: now,
      usual: {
        version: stored.version,
        opensAt: stored.opens,
        closesAt: stored.closes,
        cleaningGapMinutes: stored.gap,
      },
    },
  });
  expect((hours.body as OpeningHours).usual.closesAt).toMatch(END);

  const days = await get(`/days?month=${plus(now, 40).slice(0, 7)}`);
  expect(days.status).toBe(200);
  for (const day of (days.body as OpeningDays).days) {
    for (const { from, to } of day.open) {
      expect(from).toMatch(START);
      expect(to).toMatch(END);
      expect(to).not.toBe('00:00');
    }
  }

  const check = await get(`/part-closure?from=${plus(now, 703)}&start=00:00&end=00:30`);
  expect(check.status).toBe(200);
  expect(typeof (check.body as PartClosureCheck).closesOpenTime).toBe('boolean');
});

test('the usual hours with an old version: 409 stale, and nothing changes', async () => {
  const before = await storedUsual(suite.db);
  expect(await putUsual()).toMatchObject(refused(409, 'stale'));
  expect(await storedUsual(suite.db)).toEqual(before);
});

test('add, again, altered, remove, again, someone else, and after removal', async () => {
  const rule = harmless(plus(now, 703), suite.itemName('Worker add'));
  await checkChangesNothing(suite.db, adminId, rule);
  const sent = body(rule);

  const added = await post('/changes', sent);
  expect(added.status).toBe(201);
  const change = (added.body as OpeningHours).changes.find((c) => c.reason === rule.reason)!;
  expect(change).toEqual({
    id: expect.any(Number),
    type: 'partial_closure',
    startsOn: rule.startsOn,
    endsOn: rule.endsOn,
    startTime: '00:00',
    endTime: '00:30',
    reason: rule.reason,
    action: 'remove',
  });

  expect((await post('/changes', sent)).status).toBe(201);
  expect(await ruleCount(suite.db, rule.reason!)).toBe(1);
  const edited = { ...sent, reason: suite.itemName('Worker edited') };
  expect(await post('/changes', edited)).toMatchObject(refused(409, 'already_added'));

  const removed = await post(`/changes/${change.id}/remove`, {});
  expect(removed.status).toBe(200);
  expect((removed.body as OpeningHours).changes.map((c) => c.id)).not.toContain(change.id);
  expect((await post(`/changes/${change.id}/remove`, {})).status).toBe(200);
  expect(await post(`/changes/${change.id}/remove`, {}, owner)).toMatchObject(
    refused(409, 'stale'),
  );
  expect(await post('/changes', sent)).toMatchObject(refused(409, 'out_of_date'));
  expect(await ruleCount(suite.db, rule.reason!)).toBe(0);

  const { rows } = await suite.db.query(
    'select action, changed_by from app.hours_history where rule_id = $1 order by id',
    [change.id],
  );
  expect(rows).toEqual([
    { action: 'insert', changed_by: adminId },
    { action: 'delete', changed_by: adminId },
  ]);
});

test('end a started change, again, and by someone else', async () => {
  const reason = suite.itemName('Worker end');
  const { id, today: day } = await commitStartedRule(suite.db, adminId, reason);
  const ended = await post(`/changes/${id}/end`, {});
  expect(ended.status).toBe(200);
  expect((ended.body as OpeningHours).changes).toContainEqual(
    expect.objectContaining({ id, endsOn: plus(day, -1), action: null }),
  );
  expect((await post(`/changes/${id}/end`, {})).status).toBe(200);
  expect(await post(`/changes/${id}/end`, {}, owner)).toMatchObject(refused(409, 'stale'));
});

test('an id that is not there: 409 out_of_date', async () => {
  for (const action of ['end', 'remove']) {
    expect(await post(`/changes/999999999/${action}`, {})).toMatchObject(
      refused(409, 'out_of_date'),
    );
  }
});

test('the database refusing a date marks its field', async () => {
  // While the spa is shut, so that even a broken check closes nothing.
  const dated = (startsOn: string, endsOn: string | null): Rule => ({
    ...harmless(startsOn, suite.itemName('Refused date')),
    endsOn,
  });
  const marked = async (rule: Rule, field: string) =>
    expect(await post('/changes', body(rule))).toMatchObject(
      refused(422, 'invalid', { fields: { [field]: expect.any(String) } }),
    );
  await marked(dated(plus(now, -1), plus(now, -1)), 'startsOn');
  await marked(dated(plus(now, 900), null), 'startsOn');
  await marked(dated(plus(now, 5), plus(now, 900)), 'endsOn');
});

test('an end of 24:00 is read as a time: a past date is what gets refused', async () => {
  const rule: Rule = {
    ...harmless(plus(now, -1), suite.itemName('Midnight')),
    startTime: '23:30',
    endTime: '24:00',
  };
  expect(await post('/changes', body(rule))).toMatchObject(
    refused(422, 'invalid', { fields: { startsOn: expect.any(String) } }),
  );
});

test('a wait for the hours lock is answered 503, and writes nothing', async () => {
  const rule = harmless(plus(now, 704), suite.itemName('Worker wait'));
  await checkChangesNothing(suite.db, adminId, rule);
  await suite.db.query('begin');
  try {
    await suite.db.query('select app.lock_hours()');
    expect(await post('/changes', body(rule))).toMatchObject(refused(503, 'unavailable'));
  } finally {
    await suite.db.query('rollback');
  }
  expect(await ruleCount(suite.db, rule.reason!)).toBe(0);
});

/** All seven requests, with nothing that could save. */
const requests = async (token: string | undefined) => [
  await api(BASE, token),
  await api(`${BASE}/days?month=${now.slice(0, 7)}`, token),
  await api(`${BASE}/part-closure?from=${now}&start=16:00&end=18:00`, token),
  await putUsual(token ?? ''),
  await post(
    '/changes',
    body(harmless(plus(now, -1), suite.itemName('Never saved'))),
    token ?? '',
  ),
  await post('/changes/999999999/end', {}, token ?? ''),
  await post('/changes/999999999/remove', {}, token ?? ''),
];

test.each([
  ['a receptionist', () => reception, 403, 'forbidden'],
  ['no token', () => undefined, 401, 'unauthenticated'],
])('%s is refused every request, with no data (AC-4, AC-7)', async (_name, token, status, code) => {
  const answers = await requests(token());
  expect(answers).toHaveLength(7);
  for (const answer of answers) {
    expect(answer).toMatchObject(refused(status, code));
    expect(Object.keys(answer.body as object)).toEqual(['error']);
  }
});
