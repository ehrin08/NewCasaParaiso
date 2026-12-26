import { describe, expect, test } from 'vitest';
import {
  checkNewDatedChange,
  checkUsualHours,
  formatDate,
  formatMonth,
  formatTime,
  isLocalDate,
  isLocalMonth,
  isLocalTime,
  isRequestKey,
  monthGrid,
} from '../../../shared/hours.ts';

const usual = { version: 2, opensAt: '13:00', closesAt: '23:00', cleaningGapMinutes: 15 };
const KEY = '3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b12';
const closed = {
  requestKey: KEY,
  type: 'closed',
  startsOn: '2027-01-01',
  endsOn: '2027-01-01',
  startTime: null,
  endTime: null,
  reason: 'New Year',
};
const special = { ...closed, type: 'special_hours', startTime: '15:00', endTime: '20:00' };
const limits = { today: '2026-12-26', lastDate: '2028-12-26' };

const HALF = 'Choose a time on the hour or half hour.';
const GAP = 'Enter a gap from 0 to 120 minutes.';

const usualWith = (change: object) => checkUsualHours({ ...usual, ...change });
const fieldsOf = (result: { ok: boolean; fields?: object }) => {
  expect(result.ok).toBe(false);
  return result.fields;
};

describe('isLocalDate', () => {
  test.each(['2027-01-01', '2028-02-29', '2026-12-31', '2026-01-01', '2099-12-31'])(
    'takes %s',
    (date) => expect(isLocalDate(date)).toBe(true),
  );

  test.each([
    '2027-02-29',
    '2027-02-30',
    '2027-04-31',
    '2027-13-01',
    '2027-00-10',
    '2027-01-00',
    '2027-1-1',
    ' 2027-01-01',
    '2027-01-01 ',
    '2027-01-01\n',
    '2027-01-01T00:00:00Z',
    '+002027-01-01',
    '2025-12-31',
    '2100-01-01',
    '0027-01-01',
    'infinity',
    'today',
    '',
    null,
    20270101,
    ['2027-01-01'],
  ])('refuses %j', (date) => expect(isLocalDate(date)).toBe(false));
});

describe('isLocalMonth', () => {
  test.each(['2027-01', '2026-12', '2099-12'])('takes %s', (m) => expect(isLocalMonth(m)).toBe(true));
  test.each(['2027-13', '2027-00', '2027-1', '2027-01-01', '2027-01\n', '2025-12', '2100-01', '', null])(
    'refuses %j',
    (m) => expect(isLocalMonth(m)).toBe(false),
  );
});

describe('isLocalTime', () => {
  test.each(['00:00', '00:30', '13:00', '23:30'])('%s is a start', (time) =>
    expect(isLocalTime(time, 'start')).toBe(true),
  );
  test.each(['00:30', '23:30', '24:00'])('%s is an end', (time) =>
    expect(isLocalTime(time, 'end')).toBe(true),
  );
  test.each([
    '13:15',
    '1:00',
    '13:00:00',
    '13:00\n',
    ' 13:00',
    '24:30',
    '25:00',
    '',
    null,
    1300,
  ])('%j is neither', (time) => {
    expect(isLocalTime(time, 'start')).toBe(false);
    expect(isLocalTime(time, 'end')).toBe(false);
  });
  test('24:00 is never a start and 00:00 is never an end', () => {
    expect(isLocalTime('24:00', 'start')).toBe(false);
    expect(isLocalTime('00:00', 'end')).toBe(false);
  });
});

test('isRequestKey takes a UUID and nothing around it', () => {
  expect(isRequestKey(KEY)).toBe(true);
  expect(isRequestKey(KEY.toUpperCase())).toBe(true);
  for (const bad of ['', 'abc', `${KEY} `, `{${KEY}}`, KEY.slice(1), KEY.replace('-', ''), null, 5]) {
    expect(isRequestKey(bad), String(bad)).toBe(false);
  }
});

describe('checkUsualHours', () => {
  test('returns the four values and nothing else', () => {
    expect(usualWith({ extra: 1 })).toStrictEqual({ ok: true, value: usual });
  });

  test.each([
    { closesAt: '24:00' },
    { opensAt: '00:00', closesAt: '01:00' },
    { cleaningGapMinutes: 0 },
    { cleaningGapMinutes: 120 },
  ])('takes %j', (change) => expect(usualWith(change).ok).toBe(true));

  test.each(['01:00', '00:00', '13:00', '12:30'])('closing at %s is not after 1 PM', (closesAt) => {
    expect(fieldsOf(usualWith({ closesAt }))).toStrictEqual({
      closesAt: 'The closing time must be after the opening time.',
    });
  });

  test.each(['13:15', '24:00', '13:00:20', '', undefined, 13])('opening %j', (opensAt) => {
    expect(fieldsOf(usualWith({ opensAt }))).toStrictEqual({ opensAt: HALF });
  });

  test.each(['23:15', '', null])('closing %j', (closesAt) => {
    expect(fieldsOf(usualWith({ closesAt }))).toStrictEqual({ closesAt: HALF });
  });

  test.each([-1, 121, 7.5, Number.NaN, '15', null, undefined])('a gap of %j', (gap) => {
    expect(fieldsOf(usualWith({ cleaningGapMinutes: gap }))).toStrictEqual({
      cleaningGapMinutes: GAP,
    });
  });

  test('marks every wrong field at once', () => {
    expect(fieldsOf(usualWith({ opensAt: 'x', closesAt: 'y', cleaningGapMinutes: -1 }))).toStrictEqual(
      { opensAt: HALF, closesAt: HALF, cleaningGapMinutes: GAP },
    );
  });

  test.each([0, 1.5, '1', undefined, 2147483648])('a version of %j marks no field', (version) => {
    expect(usualWith({ version })).toStrictEqual({ ok: false, fields: {} });
  });
});

describe('checkNewDatedChange', () => {
  const check = (base: object, change: object = {}, withLimits = false) =>
    checkNewDatedChange({ ...base, ...change }, withLimits ? limits : undefined);

  test('returns the values, with the reason cleaned and nothing extra', () => {
    expect(check(closed, { reason: ' \u200BNew\n\tYear ', extra: 1 })).toStrictEqual({
      ok: true,
      value: closed,
    });
    expect(check(special)).toStrictEqual({ ok: true, value: special });
  });

  test.each([
    ['closed until further notice', closed, { endsOn: null }],
    ['several days', closed, { endsOn: '2027-01-05' }],
    ['part of a day to midnight', special, { type: 'partial_closure', startTime: '18:00', endTime: '24:00' }],
    ['from midnight', special, { startTime: '00:00', endTime: '00:30' }],
    ['255 characters', closed, { reason: 'a'.repeat(255) }],
    ['255 characters of two units each', closed, { reason: '\u{1D400}'.repeat(255) }],
  ])('takes %s', (_name, base, change) => expect(check(base, change).ok).toBe(true));

  test.each<[string, object, object, object]>([
    ['no type', closed, { type: undefined }, { type: 'Choose a type of change.' }],
    ['a prototype word', closed, { type: 'toString' }, { type: 'Choose a type of change.' }],
    ['no first date', closed, { startsOn: '', endsOn: null }, { startsOn: 'Choose the first date.' }],
    ['30 February', closed, { startsOn: '2027-02-30', endsOn: null }, { startsOn: 'Choose the first date.' }],
    ['no last date', closed, { endsOn: '' }, { endsOn: 'Choose the last date.' }],
    ['a last date left out', closed, { endsOn: undefined }, { endsOn: 'Choose the last date.' }],
    ['last before first', closed, { endsOn: '2026-12-31' }, { endsOn: 'The last date cannot be before the first date.' }],
    ['no start time', special, { startTime: null }, { startTime: 'Choose a start time.' }],
    ['no end time', special, { endTime: '' }, { endTime: 'Choose an end time.' }],
    ['a quarter hour', special, { startTime: '15:15' }, { startTime: HALF }],
    ['a start of 24:00', special, { startTime: '24:00' }, { startTime: HALF }],
    ['an end off the half hour', special, { endTime: '20:10' }, { endTime: HALF }],
    ['an end equal to the start', special, { endTime: '15:00' }, { endTime: 'The end time must be after the start time.' }],
    ['an end of 00:00', special, { endTime: '00:00' }, { endTime: 'The end time must be after the start time.' }],
    ['times on a closure', closed, { startTime: '15:00', endTime: '20:00' }, { startTime: 'Check this field.', endTime: 'Check this field.' }],
    ['times left out of a closure', closed, { startTime: undefined }, { startTime: 'Check this field.' }],
    ['no reason', closed, { reason: undefined }, { reason: 'Enter a reason.' }],
    ['spaces only', closed, { reason: '  \u00A0 ' }, { reason: 'Enter a reason.' }],
    ['no letter or digit', closed, { reason: '...' }, { reason: 'Enter a reason.' }],
    ['256 characters', closed, { reason: 'a'.repeat(256) }, { reason: 'Use 255 characters or fewer.' }],
  ])('%s', (_name, base, change, fields) => {
    expect(fieldsOf(check(base, change))).toStrictEqual(fields);
  });

  test('a wrong request key marks no field', () => {
    expect(check(closed, { requestKey: 'abc' })).toStrictEqual({ ok: false, fields: {} });
  });

  test.each<[string, object]>([
    ['today', { startsOn: '2026-12-26' }],
    ['exactly two years ahead', { startsOn: '2028-12-26', endsOn: '2028-12-26' }],
    ['until further notice', { endsOn: null }],
  ])('within the limits: %s', (_name, change) => {
    expect(check(closed, change, true).ok).toBe(true);
  });

  test.each<[string, object, object]>([
    ['yesterday', { startsOn: '2026-12-25' }, { startsOn: 'Choose today or a later date.' }],
    ['a first date too far', { startsOn: '2028-12-27', endsOn: null }, { startsOn: 'Choose a date within the next two years.' }],
    ['a last date too far', { endsOn: '2028-12-27' }, { endsOn: 'Choose a date within the next two years.' }],
  ])('outside the limits: %s', (_name, change, fields) => {
    expect(fieldsOf(check(closed, change, true))).toStrictEqual(fields);
  });

  test('without limits, today is left to the database', () => {
    expect(check(closed, { startsOn: '2026-01-01' }).ok).toBe(true);
  });
});

describe('words for dates and times', () => {
  test.each([
    ['2027-01-01', 'Friday, January 1, 2027'],
    ['2026-12-26', 'Saturday, December 26, 2026'],
    ['2028-02-29', 'Tuesday, February 29, 2028'],
  ])('formatDate(%s)', (date, words) => expect(formatDate(date)).toBe(words));

  test.each(['Pacific/Auckland', 'America/Los_Angeles', 'Pacific/Kiritimati'])(
    'the same on a device in %s',
    (zone) => {
      const before = process.env.TZ;
      process.env.TZ = zone;
      try {
        expect(formatDate('2027-01-01')).toBe('Friday, January 1, 2027');
        expect(formatMonth('2027-01')).toBe('January 2027');
        expect(monthGrid('2027-01')[0][5]).toBe('2027-01-01');
      } finally {
        if (before === undefined) delete process.env.TZ;
        else process.env.TZ = before;
      }
    },
  );

  test.each([
    ['00:00', '12:00 AM'],
    ['00:30', '12:30 AM'],
    ['11:30', '11:30 AM'],
    ['12:00', '12:00 PM'],
    ['13:00', '1:00 PM'],
    ['23:30', '11:30 PM'],
    ['24:00', '12:00 AM'],
  ])('formatTime(%s)', (time, words) => expect(formatTime(time)).toBe(words));

  test('midnight as an end can say so', () => {
    expect(formatTime('24:00', true)).toBe('12:00 AM (midnight)');
    expect(formatTime('00:00', true)).toBe('12:00 AM');
    expect(formatTime('13:00', true)).toBe('1:00 PM');
  });

  test('formatMonth', () => expect(formatMonth('2027-01')).toBe('January 2027'));
});

describe('monthGrid', () => {
  test('is weeks from Sunday, with blanks outside the month', () => {
    const grid = monthGrid('2027-01');
    expect(grid).toHaveLength(6);
    expect(grid[0]).toStrictEqual([null, null, null, null, null, '2027-01-01', '2027-01-02']);
    expect(grid[5]).toStrictEqual(['2027-01-31', null, null, null, null, null, null]);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
  });

  test('a February that fills four weeks exactly', () => {
    const grid = monthGrid('2026-02');
    expect(grid).toHaveLength(4);
    expect(grid[0][0]).toBe('2026-02-01');
    expect(grid[3][6]).toBe('2026-02-28');
  });

  test('holds 29 February', () => {
    expect(monthGrid('2028-02').flat()).toContain('2028-02-29');
  });
});
