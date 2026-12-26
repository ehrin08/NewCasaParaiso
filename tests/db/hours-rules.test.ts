// What the functions and the constraints hold (design 0005, sections 1, 4 and 9; AC-12 to
// AC-17, AC-23 to AC-26, AC-35, AC-37). Everything here is inside a transaction that is
// rolled back.
import { beforeAll, describe, expect, test } from 'vitest';
import type { PartClosureCheck } from '../../shared/api.ts';
import { attempt, sharedId } from './catalogue.ts';
import {
  call,
  conflict,
  getDays,
  getHours,
  insertRule,
  newChange,
  plus,
  rolledBack,
  storedUsual,
  today,
  tryCall,
  wrongDate,
  type AddArgs,
  type UsualArgs,
} from './hours.ts';
import { useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
let now: string;
let last: string;

beforeAll(async () => {
  admin = await sharedId(suite.db, 'admin');
  now = await today(suite.db);
  const { rows } = await suite.db.query(
    "select (app.manila_today() + interval '2 years')::date::text as day",
  );
  last = rows[0].day as string;
});

const inside = (work: () => Promise<void>) => rolledBack(suite.db, admin, work);
const day = (n: number) => plus(now, n);
const add = (over: Partial<AddArgs> = {}) =>
  tryCall(suite.db, 'add_hour_rule', newChange(over.p_starts_on ?? day(10), over));
const special = (from: string, to: string | null) =>
  add({
    p_type: 'special_hours',
    p_starts_on: from,
    p_ends_on: to,
    p_start_time: '15:00',
    p_end_time: '20:00',
  });
const usualArgs = async (over: Partial<UsualArgs> = {}): Promise<UsualArgs> => {
  const { version, opens, closes, gap } = await storedUsual(suite.db);
  return {
    p_version: version,
    p_opens_at: opens,
    p_closes_at: closes,
    p_turnaround_minutes: gap,
    ...over,
  };
};
const saveUsual = async (over: Partial<UsualArgs>) =>
  tryCall(suite.db, 'save_usual_hours', await usualArgs(over));

const CHECK = { code: '23514' };
const NOT_NULL = { code: '23502' };

describe('usual hours and the cleaning gap', () => {
  test('closing at midnight is accepted and shown as 24:00 (AC-12)', async () => {
    await inside(async () => {
      expect(await saveUsual({ p_closes_at: '24:00' })).toBe('allowed');
      expect((await getHours(suite.db)).usual).toMatchObject({
        opensAt: '13:00',
        closesAt: '24:00',
      });
    });
  });

  test('a whole day, 12:00 AM to midnight, is shown as 00:00 and 24:00', async () => {
    await inside(async () => {
      await saveUsual({ p_opens_at: '00:00', p_closes_at: '24:00' });
      expect((await getHours(suite.db)).usual).toMatchObject({
        opensAt: '00:00',
        closesAt: '24:00',
      });
    });
  });

  test.each([
    ['closing at 1:00 AM', { p_closes_at: '01:00' }, CHECK],
    ['closing when it opens', { p_closes_at: '13:00' }, CHECK],
    ['closing before it opens', { p_closes_at: '12:30' }, CHECK],
    ['00:00 as the closing time', { p_closes_at: '00:00' }, CHECK],
    ['1:15 PM', { p_opens_at: '13:15' }, CHECK],
    ['3:00:20 PM', { p_opens_at: '15:00:20' }, CHECK],
    ['no opening time', { p_opens_at: null }, NOT_NULL],
    ['no gap', { p_turnaround_minutes: null }, NOT_NULL],
    ['a gap of -1', { p_turnaround_minutes: -1 }, CHECK],
    ['a gap of 121', { p_turnaround_minutes: 121 }, CHECK],
  ])('%s is refused, and the old hours stay (AC-12, AC-13)', async (_name, over, refusal) => {
    await inside(async () => {
      const before = await storedUsual(suite.db);
      expect(await saveUsual(over)).toEqual(refusal);
      expect(await storedUsual(suite.db)).toEqual(before);
    });
  });

  test.each([0, 15, 120])('a gap of %i is accepted (AC-13)', async (gap) => {
    await inside(async () => {
      expect(await saveUsual({ p_turnaround_minutes: gap })).toBe('allowed');
      expect((await getHours(suite.db)).usual.cleaningGapMinutes).toBe(gap);
    });
  });

  test('a part of a minute is not a gap (AC-13)', async () => {
    await inside(async () => {
      expect(await saveUsual({ p_turnaround_minutes: 7.5 })).toEqual({ code: '22P02' });
    });
  });

  test('each save raises the version, and an old one is refused (AC-30)', async () => {
    await inside(async () => {
      const old = await usualArgs({ p_opens_at: '14:00' });
      await call(suite.db, 'save_usual_hours', old);
      expect((await storedUsual(suite.db)).version).toBe(old.p_version! + 1);
      expect(await saveUsual({ p_version: old.p_version! - 1 })).toEqual(conflict('stale'));
      expect(await saveUsual({ p_version: null })).toEqual(conflict('stale'));
      expect(await saveUsual({ p_version: 2147483647 })).toEqual(conflict('stale'));
    });
  });
});

describe('adding a dated change', () => {
  test('each type, for one day, up to a date and until further notice (AC-14)', async () => {
    await inside(async () => {
      let offset = 10;
      for (const type of ['closed', 'special_hours', 'partial_closure']) {
        const times = type === 'closed' ? [null, null] : ['18:00', '24:00'];
        // Open-ended last, and far off, so that the special hours do not overlap.
        for (const length of [0, 3, type === 'special_hours' ? 500 : null]) {
          const from = day((offset += 10));
          const open = length === null || length === 500;
          const answer = await add({
            p_type: type,
            p_starts_on: length === 500 ? day(500) : from,
            p_ends_on: open ? null : plus(from, length!),
            p_start_time: times[0]!,
            p_end_time: times[1]!,
            p_reason: `${type} ${length}`,
          });
          expect(answer, `${type} ${length}`).toBe('allowed');
        }
      }
      const { changes } = await getHours(suite.db);
      expect(changes).toHaveLength(9);
      for (const change of changes) {
        expect(change.action).toBe('remove');
        expect(typeof change.id).toBe('number');
        const none = change.type === 'closed';
        expect([change.startTime, change.endTime]).toEqual(
          none ? [null, null] : ['18:00', '24:00'],
        );
      }
    });
  });

  test('the reason is trimmed, and 255 characters are accepted (AC-16)', async () => {
    await inside(async () => {
      expect(await add({ p_reason: '  Holiday  ' })).toBe('allowed');
      expect(await add({ p_reason: 'a'.repeat(255) })).toBe('allowed');
      const reasons = (await getHours(suite.db)).changes.map((c) => c.reason);
      expect(reasons).toContain('Holiday');
    });
  });

  test.each([
    ['no reason', { p_reason: null }, NOT_NULL],
    ['an empty reason', { p_reason: '' }, CHECK],
    ['spaces only', { p_reason: '     ' }, CHECK],
    ['256 characters', { p_reason: 'a'.repeat(256) }, CHECK],
    ['a control character', { p_reason: 'a\u0001b' }, CHECK],
    ['a line break', { p_reason: 'a\nb' }, CHECK],
    ['a direction character', { p_reason: 'a\u202Eb' }, CHECK],
    ['no type', { p_type: null }, NOT_NULL],
    ['an unknown type', { p_type: 'holiday' }, CHECK],
    ['no first date', { p_starts_on: null, p_ends_on: null }, NOT_NULL],
    ['no request key', { p_request_key: null }, NOT_NULL],
    ['closed with times', { p_start_time: '15:00', p_end_time: '18:00' }, CHECK],
    ['closed with one time', { p_start_time: '15:00' }, CHECK],
    ['special hours without times', { p_type: 'special_hours' }, CHECK],
  ])('%s is refused (AC-16)', async (_name, over, refusal) => {
    await inside(async () => {
      expect(await add(over)).toEqual(refusal);
      expect((await getHours(suite.db)).changes).toEqual([]);
    });
  });

  test.each(['special_hours', 'partial_closure'])('the times of %s (AC-17)', async (type) => {
    await inside(async () => {
      const at = (start: string | null, end: string | null) =>
        add({ p_type: type, p_start_time: start, p_end_time: end });
      expect(await at('15:15', '18:00')).toEqual(CHECK);
      expect(await at('15:00:20', '18:00')).toEqual(CHECK);
      expect(await at('18:00', '18:00')).toEqual(CHECK);
      expect(await at('18:00', '17:00')).toEqual(CHECK);
      expect(await at('18:00', '00:00')).toEqual(CHECK);
      expect(await at('18:00', null)).toEqual(CHECK);
      expect(await at('18:00', '24:00')).toBe('allowed');
    });
  });

  test('the dates and the two-year limit on both sides (AC-15, AC-35)', async () => {
    await inside(async () => {
      const dates = (from: string, to: string | null) => add({ p_starts_on: from, p_ends_on: to });
      expect(await dates(day(-1), day(-1))).toEqual(wrongDate('past_date'));
      expect(await dates('-infinity', null)).toEqual(wrongDate('past_date'));
      expect(await dates(plus(last, 1), null)).toEqual(wrongDate('first_too_far'));
      expect(await dates('infinity', null)).toEqual(wrongDate('first_too_far'));
      expect(await dates(day(5), plus(last, 1))).toEqual(wrongDate('last_too_far'));
      expect(await dates(day(5), 'infinity')).toEqual(wrongDate('last_too_far'));
      expect(await dates(day(5), day(4))).toEqual(CHECK);
      expect(await dates(now, now)).toBe('allowed');
      expect(await dates(last, last)).toBe('allowed');
      expect(await dates(day(5), last)).toBe('allowed');
      expect(await dates(last, null)).toBe('allowed');
    });
  });

  test('special hours may not share a date; anything else may (AC-23)', async () => {
    await inside(async () => {
      expect(await special(day(10), day(12))).toBe('allowed');
      expect(await special(day(12), day(14))).toEqual(conflict('hours_overlap'));
      expect(await special(day(8), day(10))).toEqual(conflict('hours_overlap'));
      expect(await special(day(9), null)).toEqual(conflict('hours_overlap'));
      expect(await special(day(13), day(13))).toBe('allowed');
      expect(await special(day(9), day(9))).toBe('allowed');
      // Open-ended: nothing later fits, however far.
      expect(await special(day(20), null)).toBe('allowed');
      expect(await special(day(500), day(500))).toEqual(conflict('hours_overlap'));
      expect(await add({ p_starts_on: day(10), p_ends_on: null })).toBe('allowed');
      const block = { p_type: 'partial_closure', p_start_time: '16:00', p_end_time: '17:00' };
      expect(await add(block)).toBe('allowed');
      expect(await add(block)).toBe('allowed');
    });
  });
});

describe('the constraints, written to directly', () => {
  const insert = (over: Record<string, unknown>) => {
    const row: Record<string, unknown> = {
      type: 'closed',
      starts_on: day(10),
      ends_on: day(10),
      start_time: null,
      end_time: null,
      reason: 'Direct',
      created_by: admin,
      ...over,
    };
    const columns = Object.keys(row);
    return attempt(
      suite.db,
      `insert into app.operating_hour_rules (request_key, ${columns.join(', ')})
       values (gen_random_uuid(), ${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
      columns.map((column) => row[column]),
    );
  };
  const part = (start: string, end: string) =>
    insert({ type: 'partial_closure', start_time: start, end_time: end });

  test('times', async () => {
    await inside(async () => {
      expect(await part('13:15', '18:00')).toEqual(CHECK);
      expect(await part('15:00:20', '18:00')).toEqual(CHECK);
      expect(await part('18:00', '00:00')).toEqual(CHECK);
      expect(await insert({ start_time: '15:00', end_time: '18:00' })).toEqual(CHECK);
      expect(await part('23:30', '24:00')).toBe('allowed');
    });
  });

  test('dates, reason and type', async () => {
    await inside(async () => {
      expect(await insert({ starts_on: 'infinity', ends_on: null })).toEqual(CHECK);
      expect(await insert({ starts_on: '-infinity' })).toEqual(CHECK);
      expect(await insert({ ends_on: 'infinity' })).toEqual(CHECK);
      expect(await insert({ ends_on: day(9) })).toEqual(CHECK);
      expect(await insert({ reason: 'a'.repeat(256) })).toEqual(CHECK);
      expect(await insert({ type: 'other' })).toEqual(CHECK);
      expect(await insert({ created_by: null })).toEqual(NOT_NULL);
    });
  });

  test('second special hours on a date, also when open-ended', async () => {
    await inside(async () => {
      const hours = { type: 'special_hours', start_time: '10:00', end_time: '11:00' };
      expect(await insert({ ...hours, ends_on: null })).toBe('allowed');
      expect(await insert({ ...hours, starts_on: day(900), ends_on: day(900) })).toEqual({
        code: '23P01',
      });
    });
  });

  test('the settings row', async () => {
    await inside(async () => {
      const set = (text: string) => attempt(suite.db, `update app.settings set ${text}`);
      expect(await set("closes_at = '13:00'")).toEqual(CHECK);
      expect(await set("opens_at = '13:00:20'")).toEqual(CHECK);
      expect(await set("closes_at = '23:15'")).toEqual(CHECK);
      expect(await set('turnaround_minutes = 121')).toEqual(CHECK);
      expect(await set('turnaround_minutes = -1')).toEqual(CHECK);
    });
  });
});

describe('the list: order, actions, ending and removing', () => {
  async function seed() {
    const rule = (startsOn: string, endsOn: string | null, reason: string) =>
      insertRule(suite.db, admin, { type: 'closed', startsOn, endsOn, reason });
    return {
      coming: await rule(day(20), day(21), 'Coming'),
      open: await rule(day(-3), null, 'Started, open'),
      todayOnly: await rule(now, now, 'Today'),
      endsToday: await rule(day(-2), now, 'Ends today'),
      overOld: await rule(day(-20), day(-10), 'Over long ago'),
      over: await rule(day(-5), day(-1), 'Over'),
    };
  }

  test('current and coming by first date, then past ones, most recent first', async () => {
    await inside(async () => {
      await seed();
      const { changes, today: at, lastDate } = await getHours(suite.db);
      expect([at, lastDate]).toEqual([now, last]);
      expect(changes.map((c) => [c.reason, c.action])).toEqual([
        ['Started, open', 'end'],
        ['Ends today', 'end'],
        ['Today', 'remove'],
        ['Coming', 'remove'],
        ['Over', null],
        ['Over long ago', null],
      ]);
      expect(changes[0]).toMatchObject({ startsOn: day(-3), endsOn: null });
    });
  });

  test('ending makes yesterday the last day, keeps it and reopens today (AC-24)', async () => {
    await inside(async () => {
      const id = await insertRule(suite.db, admin, {
        type: 'closed',
        startsOn: day(-3),
        endsOn: null,
      });
      const after = await call(suite.db, 'end_hour_rule', { p_id: id });
      expect(after.changes).toEqual([
        expect.objectContaining({ id, endsOn: day(-1), action: null }),
      ]);
      const { days } = await getDays(suite.db, now.slice(0, 7));
      expect(days[0]).toMatchObject({ date: now, state: 'open', reasons: [] });
    });
  });

  test('removing takes it off the list and restores the dates (AC-25)', async () => {
    await inside(async () => {
      const ids = await seed();
      await call(suite.db, 'remove_hour_rule', { p_id: ids.todayOnly });
      const after = await call(suite.db, 'remove_hour_rule', { p_id: ids.coming });
      const left = after.changes.map((c) => c.id);
      expect(left).not.toContain(ids.todayOnly);
      expect(left).not.toContain(ids.coming);
      expect(left).toHaveLength(4);
    });
  });

  test('the wrong action, a finished change and an unknown id are refused (AC-26)', async () => {
    await inside(async () => {
      const ids = await seed();
      const before = await getHours(suite.db);
      const end = (p_id: number | null) => tryCall(suite.db, 'end_hour_rule', { p_id });
      const remove = (p_id: number | null) => tryCall(suite.db, 'remove_hour_rule', { p_id });
      for (const id of [ids.over, ids.overOld]) {
        expect(await end(id)).toEqual(conflict('out_of_date'));
        expect(await remove(id)).toEqual(conflict('out_of_date'));
      }
      // A started change is ended, never removed; one from today on the other way round.
      expect(await remove(ids.open)).toEqual(conflict('out_of_date'));
      expect(await remove(ids.endsToday)).toEqual(conflict('out_of_date'));
      expect(await end(ids.todayOnly)).toEqual(conflict('out_of_date'));
      expect(await end(ids.coming)).toEqual(conflict('out_of_date'));
      for (const id of [-1, null]) {
        expect(await end(id)).toEqual(conflict('out_of_date'));
        expect(await remove(id)).toEqual(conflict('out_of_date'));
      }
      expect(await getHours(suite.db)).toEqual(before);
    });
  });
});

describe('is a part-day closure where the spa is closed anyway (AC-37)', () => {
  const closes = async (from: string, to: string | null, start: string, end: string) =>
    (
      await call<PartClosureCheck>(suite.db, 'check_part_closure', {
        p_starts_on: from,
        p_ends_on: to,
        p_start_time: start,
        p_end_time: end,
      })
    ).closesOpenTime;

  test('inside and outside the open hours, closed days and special hours', async () => {
    await inside(async () => {
      expect(await closes(day(5), day(5), '16:00', '18:00')).toBe(true);
      expect(await closes(day(5), day(5), '08:00', '13:00')).toBe(false);
      expect(await closes(day(5), day(5), '23:00', '24:00')).toBe(false);
      await insertRule(suite.db, admin, { type: 'closed', startsOn: day(5), endsOn: day(6) });
      expect(await closes(day(5), day(6), '16:00', '18:00')).toBe(false);
      // One open day in the range is enough.
      expect(await closes(day(5), day(7), '16:00', '18:00')).toBe(true);
      await insertRule(suite.db, admin, {
        type: 'special_hours',
        startsOn: day(9),
        endsOn: day(9),
        startTime: '08:00',
        endTime: '12:00',
      });
      expect(await closes(day(9), day(9), '08:00', '09:00')).toBe(true);
      expect(await closes(day(9), day(9), '16:00', '18:00')).toBe(false);
    });
  });

  test('until further notice looks past every change', async () => {
    await inside(async () => {
      await insertRule(suite.db, admin, { type: 'closed', startsOn: now, endsOn: last });
      expect(await closes(day(1), null, '16:00', '18:00')).toBe(true);
      expect(await closes(last, null, '16:00', '18:00')).toBe(true);
      expect(await closes(day(1), last, '16:00', '18:00')).toBe(false);
    });
  });

  test('a wrong range is refused before anything is read', async () => {
    await inside(async () => {
      const check = (over: object) =>
        tryCall(suite.db, 'check_part_closure', {
          p_starts_on: day(5),
          p_ends_on: day(5),
          p_start_time: '16:00',
          p_end_time: '18:00',
          ...over,
        });
      for (const over of [
        { p_starts_on: null },
        { p_starts_on: 'infinity' },
        { p_starts_on: '-infinity' },
        { p_ends_on: 'infinity' },
        { p_ends_on: '-infinity' },
        { p_ends_on: day(4) },
        { p_end_time: '16:00' },
        { p_end_time: '15:00' },
        { p_start_time: null },
        { p_end_time: null },
      ]) {
        expect(await check(over), JSON.stringify(over)).toEqual(wrongDate('wrong_range'));
      }
      expect(await check({ p_starts_on: day(-1) })).toEqual(wrongDate('past_date'));
      expect(await check({ p_starts_on: plus(last, 1), p_ends_on: null })).toEqual(
        wrongDate('first_too_far'),
      );
      expect(await check({ p_ends_on: plus(last, 1) })).toEqual(wrongDate('last_too_far'));
      expect(await check({ p_starts_on: now, p_ends_on: last })).toBe('allowed');
    });
  });
});

describe('the days of a month', () => {
  test('days before today are left out, and a past month has none', async () => {
    await inside(async () => {
      const { today: at, days } = await getDays(suite.db, now.slice(0, 7));
      expect(at).toBe(now);
      expect(days[0]!.date).toBe(now);
      expect(days.every((d) => d.date.startsWith(now.slice(0, 7)))).toBe(true);
      expect((await getDays(suite.db, '2026-01')).days).toEqual([]);
      expect((await getDays(suite.db, '2099-12')).days).toHaveLength(31);
    });
  });

  test('times are HH:MM, and midnight at the end of a date is 24:00 (AC-19)', async () => {
    await inside(async () => {
      const date = '2099-03-10';
      const rule = (type: 'special_hours' | 'partial_closure', from: string, to: string) =>
        insertRule(suite.db, admin, {
          type,
          startsOn: date,
          endsOn: date,
          startTime: from,
          endTime: to,
          reason: `${type} ${from}`,
        });
      await rule('special_hours', '00:00', '24:00');
      await rule('partial_closure', '00:30', '23:30');
      const { days } = await getDays(suite.db, '2099-03');
      expect(days).toHaveLength(31);
      expect(days.find((d) => d.date === date)).toEqual({
        date,
        state: 'part_closed',
        open: [
          { from: '00:00', to: '00:30' },
          { from: '23:30', to: '24:00' },
        ],
        reasons: ['special_hours 00:00', 'partial_closure 00:30'],
      });
      expect(days[0]).toEqual({
        date: '2099-03-01',
        state: 'open',
        open: [{ from: '13:00', to: '23:00' }],
        reasons: [],
      });
    });
  });

  test('a closed day has no open times', async () => {
    await inside(async () => {
      await insertRule(suite.db, admin, {
        type: 'closed',
        startsOn: '2099-03-01',
        endsOn: null,
        reason: 'Shut',
      });
      const { days } = await getDays(suite.db, '2099-03');
      expect(days[0]).toEqual({ date: '2099-03-01', state: 'closed', open: [], reasons: ['Shut'] });
    });
  });

  test.each([null, 'infinity', '-infinity', '2025-12-31', '2100-01-01'])(
    'the month %s is refused',
    async (month) => {
      await inside(async () => {
        expect(await tryCall(suite.db, 'get_opening_days', { p_month: month })).toEqual(
          wrongDate('wrong_range'),
        );
      });
    },
  );
});
