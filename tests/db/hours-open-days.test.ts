// The open time of a date (design 0005, section 3; R15, R22; AC-11, AC-18 to AC-22, AC-36),
// asked of app.open_days itself, inside transactions that are rolled back. Far-off fixed
// dates where the calendar matters.
import { beforeAll, describe, expect, test } from 'vitest';
import { attempt, sharedId } from './catalogue.ts';
import {
  insertRule,
  openDays,
  plus,
  rolledBack,
  today,
  type Rule,
} from './hours.ts';
import { useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
let now: string;
beforeAll(async () => {
  admin = await sharedId(suite.db, 'admin');
  now = await today(suite.db);
});

const inside = (work: () => Promise<void>) => rolledBack(suite.db, admin, work);
const add = (rule: Rule) => insertRule(suite.db, admin, rule);
const closed = (startsOn: string, endsOn: string | null, reason: string) =>
  add({ type: 'closed', startsOn, endsOn, reason });
const special = (startsOn: string, endsOn: string | null, from: string, to: string, why = 'S') =>
  add({ type: 'special_hours', startsOn, endsOn, startTime: from, endTime: to, reason: why });
const block = (startsOn: string, endsOn: string | null, from: string, to: string, why = 'B') =>
  add({ type: 'partial_closure', startsOn, endsOn, startTime: from, endTime: to, reason: why });

const one = async (date: string) => (await openDays(suite.db, date))[0]!;
const summary = async (date: string) => {
  const { state, open, reasons } = await one(date);
  return [state, open, reasons];
};
const USUAL = ['13:00-23:00'];
const usualDay = ['open', USUAL, []];

test('new usual hours hold for every date without a change, today included (AC-11)', async () => {
  await inside(async () => {
    await suite.db.query("update app.settings set opens_at = '15:00', closes_at = '20:00'");
    for (const date of [now, plus(now, 1), plus(now, 700)]) {
      expect(await summary(date)).toEqual(['open', ['15:00-20:00'], []]);
    }
  });
});

test('special hours on their date, the usual ones the next (AC-18)', async () => {
  await inside(async () => {
    await special('2090-05-01', '2090-05-01', '15:00', '20:00', 'Short day');
    expect(await summary('2090-05-01')).toEqual(['special', ['15:00-20:00'], ['Short day']]);
    expect(await summary('2090-05-02')).toEqual(usualDay);
    expect(await summary('2090-04-30')).toEqual(usualDay);
  });
});

test('a part-day closure cuts its block out (AC-19)', async () => {
  await inside(async () => {
    await block('2090-05-01', '2090-05-01', '16:00', '18:00', 'Meeting');
    expect(await summary('2090-05-01')).toEqual([
      'part_closed',
      ['13:00-16:00', '18:00-23:00'],
      ['Meeting'],
    ]);
  });
});

test('a closure until further notice still holds 150 days on (AC-20)', async () => {
  await inside(async () => {
    await closed(now, null, 'Renovation');
    expect(await summary(plus(now, 150))).toEqual(['closed', [], ['Renovation']]);
    expect(await summary(plus(now, 5000))).toEqual(['closed', [], ['Renovation']]);
  });
});

test('closed beats special hours, and the oldest closure gives the reason (AC-21)', async () => {
  await inside(async () => {
    await special('2090-05-01', '2090-05-01', '15:00', '20:00');
    await closed('2090-05-01', '2090-05-02', 'First');
    await closed('2090-04-01', null, 'Second');
    await block('2090-05-01', '2090-05-01', '16:00', '18:00');
    expect(await summary('2090-05-01')).toEqual(['closed', [], ['First']]);
  });
});

test('a block is cut from the special hours, with both reasons (AC-22)', async () => {
  await inside(async () => {
    await special('2090-05-01', '2090-05-01', '15:00', '20:00', 'Special');
    await block('2090-05-01', '2090-05-01', '16:00', '17:00', 'Block');
    expect(await summary('2090-05-01')).toEqual([
      'part_closed',
      ['15:00-16:00', '17:00-20:00'],
      ['Special', 'Block'],
    ]);
  });
});

test('several blocks: all cut out, overlapping ones too, reasons oldest first', async () => {
  await inside(async () => {
    await block('2090-05-01', '2090-05-01', '18:00', '19:00', 'Later, but older');
    await block('2090-05-01', '2090-05-01', '14:00', '16:00', 'A');
    await block('2090-05-01', '2090-05-01', '15:00', '17:00', 'B');
    expect(await summary('2090-05-01')).toEqual([
      'part_closed',
      ['13:00-14:00', '17:00-18:00', '19:00-23:00'],
      ['Later, but older', 'A', 'B'],
    ]);
  });
});

test('blocks that together close the whole day give closed, with all reasons (AC-36)', async () => {
  await inside(async () => {
    await block('2090-05-01', '2090-05-01', '00:00', '18:00', 'Morning');
    await block('2090-05-01', '2090-05-01', '18:00', '24:00', 'Evening');
    expect(await summary('2090-05-01')).toEqual(['closed', [], ['Morning', 'Evening']]);
  });
});

test('a block outside the open hours changes neither state nor reasons', async () => {
  await inside(async () => {
    await block('2090-05-01', '2090-05-01', '08:00', '13:00');
    await block('2090-05-01', '2090-05-01', '23:00', '24:00');
    expect(await summary('2090-05-01')).toEqual(usualDay);
    await special('2090-05-02', '2090-05-02', '15:00', '20:00', 'Special');
    await block('2090-05-02', '2090-05-02', '13:00', '15:00');
    expect(await summary('2090-05-02')).toEqual(['special', ['15:00-20:00'], ['Special']]);
  });
});

test('midnight belongs to its own date and leaves the next alone', async () => {
  await inside(async () => {
    await special('2090-05-01', '2090-05-01', '18:00', '24:00', 'Late');
    expect(await summary('2090-05-01')).toEqual(['special', ['18:00-24:00'], ['Late']]);
    await block('2090-05-03', '2090-05-03', '00:00', '00:30');
    expect(await summary('2090-05-02')).toEqual(usualDay);
    await suite.db.query("update app.settings set opens_at = '00:00', closes_at = '24:00'");
    expect((await one('2090-05-02')).open).toEqual(['00:00-24:00']);
    expect((await one('2090-05-03')).open).toEqual(['00:30-24:00']);
    const { rows } = await suite.db.query(
      `select upper(app.manila_range('2090-05-01', '23:00', '24:00'))
            = lower(app.manila_range('2090-05-02', '00:00', '01:00')) as same`,
    );
    expect(rows[0].same).toBe(true);
  });
});

test('29 February and the end of a year', async () => {
  await inside(async () => {
    await closed('2092-02-29', '2092-02-29', 'Leap');
    const leap = await openDays(suite.db, '2092-02-28', '2092-03-01');
    expect(leap.map((d) => [d.day, d.state])).toEqual([
      ['2092-02-28', 'open'],
      ['2092-02-29', 'closed'],
      ['2092-03-01', 'open'],
    ]);
    await closed('2090-12-31', '2091-01-01', 'New Year');
    const turn = await openDays(suite.db, '2090-12-30', '2091-01-02');
    expect(turn.map((d) => [d.day, d.state])).toEqual([
      ['2090-12-30', 'open'],
      ['2090-12-31', 'closed'],
      ['2091-01-01', 'closed'],
      ['2091-01-02', 'open'],
    ]);
  });
});

test('open-ended special hours and blocks hold on every later date', async () => {
  await inside(async () => {
    await special(plus(now, 10), null, '15:00', '20:00', 'New season');
    await block(plus(now, 10), null, '16:00', '17:00', 'Cleaning');
    for (const date of [plus(now, 10), plus(now, 3000)]) {
      expect(await summary(date)).toEqual([
        'part_closed',
        ['15:00-16:00', '17:00-20:00'],
        ['New season', 'Cleaning'],
      ]);
    }
    expect(await summary(plus(now, 9))).toEqual(usualDay);
  });
});

test('a visit fits only when the whole of it is open', async () => {
  await inside(async () => {
    await block('2090-05-01', '2090-05-01', '16:00', '18:00');
    const fits = async (from: string, to: string) =>
      (
        await suite.db.query(
          `select app.manila_range('2090-05-01', $1, $2) <@ hours as fits
           from app.open_days('2090-05-01', '2090-05-01')`,
          [from, to],
        )
      ).rows[0].fits;
    expect(await fits('13:00', '16:00')).toBe(true);
    expect(await fits('15:30', '18:30')).toBe(false);
    expect(await fits('22:00', '23:30')).toBe(false);
  });
});

describe('the range', () => {
  test('800 days apart at most, and no missing or endless date', async () => {
    await inside(async () => {
      expect(await openDays(suite.db, now, plus(now, 800))).toHaveLength(801);
      const ask = (from: string | null, to: string | null) =>
        attempt(suite.db, 'select * from app.open_days($1, $2)', [from, to]);
      expect(await ask(now, plus(now, 801))).toEqual({ code: '22023' });
      expect(await ask(null, now)).toEqual({ code: '22023' });
      expect(await ask(now, null)).toEqual({ code: '22023' });
      // PostgreSQL itself refuses to subtract an endless date, before the check can.
      expect(await ask(now, 'infinity')).toEqual({ code: '22008' });
      expect(await ask('-infinity', now)).toEqual({ code: '22008' });
      expect(await openDays(suite.db, plus(now, 1), now)).toEqual([]);
    });
  });
});

test('the time zone of the session changes nothing (R1, AC-27)', async () => {
  await inside(async () => {
    await special('2090-05-01', '2090-05-01', '18:00', '24:00');
    const seen: unknown[] = [];
    for (const zone of ['UTC', 'America/Los_Angeles', 'Pacific/Auckland']) {
      await suite.db.query(`set local time zone '${zone}'`);
      seen.push([await today(suite.db), await one('2090-05-01')]);
    }
    expect(seen[1]).toEqual(seen[0]);
    expect(seen[2]).toEqual(seen[0]);
  });
});
