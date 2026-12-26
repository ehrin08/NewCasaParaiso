import { describe, expect, test } from 'vitest';
import type { OpeningDay } from '../../../shared/api.ts';
import {
  addMonths,
  cellSentence,
  changedDays,
  readAddress,
  writeAddress,
} from '../../../src/pages/hours/calendar.ts';

const day = (date: string, extra: Partial<OpeningDay> = {}): OpeningDay => ({
  date,
  state: 'open',
  open: [{ from: '13:00', to: '23:00' }],
  reasons: [],
  ...extra,
});
const closed = (date: string, reason = "New Year's Day") =>
  day(date, { state: 'closed', open: [], reasons: [reason] });

describe('months', () => {
  test.each([
    ['2027-12', 1, '2028-01'],
    ['2027-01', -1, '2026-12'],
    ['2026-12', 0, '2026-12'],
  ] as const)('%s and %i is %s', (month, step, result) => {
    expect(addMonths(month, step)).toBe(result);
  });

  test.each([
    ['', '2026-12', 1],
    ['month=2027-01&page=2', '2027-01', 2],
    ['month=2026-11', '2026-12', 1],
    ['month=2099-12', '2099-12', 1],
    ['month=2100-01', '2026-12', 1],
    ['month=2027-13&page=0', '2026-12', 1],
    ['month=soon&page=1.5', '2026-12', 1],
  ])('the address "%s" shows %s, page %i', (search, month, page) => {
    expect(readAddress(new URLSearchParams(search), '2026-12')).toEqual({ month, page });
  });

  test('defaults are left out of the address', () => {
    expect(writeAddress({ month: '2026-12', page: 1 }, '2026-12')).toBe('');
    expect(writeAddress({ month: '2027-01', page: 2 }, '2026-12')).toBe('?month=2027-01&page=2');
  });
});

describe('AC-28 what a screen reader hears for a day', () => {
  test.each<[string, OpeningDay | undefined, string]>([
    ['2026-12-26', day('2026-12-26'), 'Saturday, December 26, 2026, today. Open 1:00 PM to 11:00 PM.'],
    ['2027-01-01', closed('2027-01-01'), "Friday, January 1, 2027. Closed. Reason: New Year's Day."],
    [
      '2027-01-02',
      day('2027-01-02', {
        state: 'part_closed',
        open: [
          { from: '13:00', to: '16:00' },
          { from: '18:00', to: '24:00' },
        ],
        reasons: ['Meeting.', 'Cleaning'],
      }),
      'Saturday, January 2, 2027. Part closed. Open 1:00 PM to 4:00 PM and 6:00 PM to 12:00 AM. Reason: Meeting.; Cleaning.',
    ],
    [
      '2027-01-03',
      day('2027-01-03', { state: 'special', reasons: ['Fiesta!'] }),
      'Sunday, January 3, 2027. Special. Open 1:00 PM to 11:00 PM. Reason: Fiesta!',
    ],
    ['2026-12-25', undefined, 'Friday, December 25, 2026. Past.'],
  ])('%s', (date, entry, sentence) => {
    expect(cellSentence(date, '2026-12-26', entry)).toBe(sentence);
  });

  test('a day from today with no answer for it is never called open', () => {
    expect(cellSentence('2027-01-01', '2026-12-26', undefined)).toBe('Friday, January 1, 2027.');
  });
});

describe('changed days, listed on phones', () => {
  test('none', () => {
    expect(changedDays([day('2027-01-01')])).toEqual([]);
  });

  test('days next to each other with the same state, times and reason are one entry', () => {
    expect(
      changedDays([
        closed('2027-01-01', 'Holiday'),
        closed('2027-01-02', 'Holiday'),
        closed('2027-01-03', 'Repairs'),
        day('2027-01-04'),
        closed('2027-01-05', 'Repairs'),
        day('2027-01-06', { state: 'special', reasons: ['Fiesta'] }),
      ]).map(({ when, what }) => [when, what]),
    ).toEqual([
      ['Friday, January 1, 2027 to Saturday, January 2, 2027', 'Closed. Holiday'],
      ['Sunday, January 3, 2027', 'Closed. Repairs'],
      ['Tuesday, January 5, 2027', 'Closed. Repairs'],
      ['Wednesday, January 6, 2027', 'Special. 1:00 PM to 11:00 PM. Fiesta'],
    ]);
  });

  test('a gap in the dates given is not bridged', () => {
    expect(changedDays([closed('2027-01-01', 'A'), closed('2027-01-03', 'A')])).toHaveLength(2);
  });
});
