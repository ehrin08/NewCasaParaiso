import { describe, expect, test } from 'vitest';
import {
  blankChange,
  changeBody,
  changeErrors,
  changeSummary,
  CLOSING_TIMES,
  OPENING_TIMES,
  partQuestion,
  usualBody,
  usualErrors,
  usualSummary,
  valuesOfUsual,
} from '../../../src/pages/hours/form.ts';

const limits = { today: '2026-12-26', lastDate: '2028-12-26' };
const usual = { version: 3, opensAt: '13:00', closesAt: '23:00', cleaningGapMinutes: 15 };
const values = (extra: Partial<ReturnType<typeof blankChange>>) => ({ ...blankChange(), ...extra });
const NEW_YEAR = 'Friday, January 1, 2027';
const MISSING = 'Choose the type, dates and times to see what will happen.';

describe('AC-12, AC-13 the usual hours', () => {
  test('the choices', () => {
    expect(OPENING_TIMES[0]).toEqual(['00:00', '12:00 AM']);
    expect(OPENING_TIMES.at(-1)).toEqual(['23:30', '11:30 PM']);
    expect(CLOSING_TIMES[0]).toEqual(['00:30', '12:30 AM']);
    expect(CLOSING_TIMES.at(-1)).toEqual(['24:00', '12:00 AM (midnight)']);
    expect([OPENING_TIMES.length, CLOSING_TIMES.length]).toEqual([48, 48]);
  });

  test('loaded values give the same thing back, with the version', () => {
    expect(valuesOfUsual(usual)).toEqual({
      opensAt: '13:00',
      closesAt: '23:00',
      cleaningGapMinutes: '15',
    });
    expect(usualBody(valuesOfUsual(usual), 3)).toEqual(usual);
  });

  test.each(['', '-1', '121', '7.5', '1e1', 'ten'])('a gap of "%s" is refused', (gap) => {
    expect(usualErrors({ ...valuesOfUsual(usual), cleaningGapMinutes: gap })).toEqual({
      cleaningGapMinutes: 'Enter a gap from 0 to 120 minutes.',
    });
  });

  test('the summary', () => {
    expect(usualSummary({ opensAt: '13:00', closesAt: '24:00', cleaningGapMinutes: '1' })).toBe(
      'The spa will be open from 1:00 PM to 12:00 AM (midnight) every day, with a cleaning gap of 1 minute. Closures and special hours still apply.',
    );
    expect(usualSummary({ opensAt: '13:00', closesAt: '13:00', cleaningGapMinutes: '0' })).toBe(
      'Fix the marked field to see what will happen.',
    );
  });
});

describe('adding a change', () => {
  test('nothing is chosen at first except "That day only"', () => {
    expect(blankChange()).toEqual({
      type: '',
      startsOn: '',
      howLong: 'day',
      endsOn: '',
      startTime: '',
      endTime: '',
      reason: '',
    });
  });

  test('every field shown is marked, in screen order, and no hidden one', () => {
    expect(Object.entries(changeErrors(blankChange(), limits))).toEqual([
      ['type', 'Choose a type of change.'],
      ['startsOn', 'Choose the first date.'],
      ['reason', 'Enter a reason.'],
    ]);
    expect(
      Object.keys(changeErrors(values({ type: 'partial_closure', howLong: 'until' }), limits)),
    ).toEqual(['startsOn', 'endsOn', 'startTime', 'endTime', 'reason']);
  });

  test.each([
    ['2026-12-25', 'Choose today or a later date.'],
    ['2028-12-27', 'Choose a date within the next two years.'],
  ])('AC-15, AC-35 a first date of %s', (startsOn, message) => {
    expect(changeErrors(values({ type: 'closed', startsOn, reason: 'x' }), limits)).toEqual({
      startsOn: message,
    });
  });

  test('what is sent', () => {
    const one = values({ type: 'closed', startsOn: '2027-01-01', reason: ' New  Year ' });
    const key = '00000000-0000-4000-8000-000000000000';
    expect(changeBody(one, key)).toEqual({
      requestKey: key,
      type: 'closed',
      startsOn: '2027-01-01',
      endsOn: '2027-01-01',
      startTime: null,
      endTime: null,
      reason: 'New Year',
    });
    expect(changeBody({ ...one, howLong: 'forever' }, key)?.endsOn).toBeNull();
    expect(changeBody({ ...one, howLong: 'until', endsOn: '2027-01-03' }, key)?.endsOn).toBe(
      '2027-01-03',
    );
  });

  const special = { type: 'special_hours', startTime: '15:00', endTime: '24:00' };
  const part = { type: 'partial_closure', startTime: '16:00', endTime: '18:00' };

  test.each<[string, Partial<ReturnType<typeof blankChange>>, string]>([
    ['nothing', {}, MISSING],
    ['a past date', { type: 'closed', startsOn: '2026-01-01' }, MISSING],
    ['closed, one day', { type: 'closed', startsOn: '2027-01-01' }, `The spa will be closed on ${NEW_YEAR}.`],
    [
      'closed, last date the same',
      { type: 'closed', startsOn: '2027-01-01', howLong: 'until', endsOn: '2027-01-01' },
      `The spa will be closed on ${NEW_YEAR}.`,
    ],
    [
      'closed from today on',
      { type: 'closed', startsOn: '2026-12-26', howLong: 'forever' },
      'The spa will be closed from Saturday, December 26, 2026, until further notice. This starts today.',
    ],
    [
      'special hours over a range',
      { ...special, startsOn: '2027-01-01', howLong: 'until', endsOn: '2027-01-02' },
      `The opening hours from ${NEW_YEAR} to Saturday, January 2, 2027 will be 3:00 PM to 12:00 AM (midnight), instead of the usual 1:00 PM to 11:00 PM. Any closure on the same dates still applies.`,
    ],
    ['part of one day', { ...part, startsOn: '2027-01-01' }, `The spa will be closed from 4:00 PM to 6:00 PM on ${NEW_YEAR}.`],
    [
      'part of many days',
      { ...part, startsOn: '2027-01-01', howLong: 'forever' },
      `The spa will be closed from 4:00 PM to 6:00 PM each day from ${NEW_YEAR}, until further notice.`,
    ],
  ])('the summary: %s', (_name, extra, sentence) => {
    expect(changeSummary(values(extra), limits, usual)).toBe(sentence);
  });

  test('the server is asked about a part closure only once dates and times are right', () => {
    expect(partQuestion(values({ ...part, startsOn: '2027-01-01' }), limits)).toEqual({
      from: '2027-01-01',
      to: '2027-01-01',
      start: '16:00',
      end: '18:00',
    });
    expect(
      partQuestion(values({ ...part, startsOn: '2027-01-01', howLong: 'forever' }), limits)?.to,
    ).toBeNull();
    expect(partQuestion(values({ ...part, startsOn: '2026-01-01' }), limits)).toBeNull();
    expect(partQuestion(values({ ...part, endTime: '', startsOn: '2027-01-01' }), limits)).toBeNull();
    expect(partQuestion(values({ ...special, startsOn: '2027-01-01' }), limits)).toBeNull();
  });
});
