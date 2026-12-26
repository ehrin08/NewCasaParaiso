import { describe, expect, test } from 'vitest';
import type { DatedChange } from '../../../shared/api.ts';
import {
  askText,
  countLine,
  dateLines,
  pageOfChanges,
  refusedAction,
  statusOf,
  timesText,
} from '../../../src/pages/hours/changes.ts';

const change = (extra: Partial<DatedChange> = {}): DatedChange => ({
  id: 1,
  type: 'closed',
  startsOn: '2027-01-01',
  endsOn: '2027-01-01',
  startTime: null,
  endTime: null,
  reason: "New Year's Day",
  action: 'remove',
  ...extra,
});
const NEW_YEAR = 'Friday, January 1, 2027';

describe('AC-14 a change in the list', () => {
  test('one day, a range and no end', () => {
    expect(dateLines(change())).toEqual([NEW_YEAR]);
    expect(dateLines(change({ endsOn: '2027-01-02' }))).toEqual([
      `${NEW_YEAR} to Saturday, January 2, 2027`,
    ]);
    expect(dateLines(change({ endsOn: null }))).toEqual([
      `From ${NEW_YEAR}`,
      'Until further notice',
    ]);
  });

  test('times', () => {
    expect(timesText(change())).toBe('All day');
    expect(timesText(change({ type: 'special_hours', startTime: '18:00', endTime: '24:00' }))).toBe(
      '6:00 PM to 12:00 AM',
    );
  });

  test.each([
    ['2027-01-01', '2027-01-01', 'Coming', '2026-12-31'],
    ['2027-01-01', '2027-01-01', 'Now', '2027-01-01'],
    ['2027-01-01', null, 'Now', '2028-06-01'],
    ['2027-01-01', '2027-01-05', 'Past', '2027-01-06'],
  ] as const)('%s to %s is %s', (startsOn, endsOn, status, today) => {
    expect(statusOf(change({ startsOn, endsOn }), today)).toBe(status);
  });

  test('15 to a page, and a page past the end shows the last', () => {
    const many = Array.from({ length: 31 }, (_, id) => change({ id }));
    expect(pageOfChanges(many, 9)).toMatchObject({ page: 3, pages: 3, total: 31, first: 31, last: 31 });
    expect(pageOfChanges(many, 2).rows.map((row) => row.id)[0]).toBe(15);
    expect(countLine(pageOfChanges(many, 1))).toBe('Showing 1 to 15 of 31 changes');
    expect(countLine(pageOfChanges([change()], 1))).toBe('Showing 1 to 1 of 1 change');
  });
});

describe('AC-29 what End and Remove ask', () => {
  test('End names yesterday, across a year', () => {
    const open = change({ startsOn: '2026-12-20', endsOn: null, reason: 'Repairs.', action: 'end' });
    expect(askText(open, 'end', '2027-01-01')).toEqual({
      title: 'End this change?',
      message:
        'Closed, from Sunday, December 20, 2026: Repairs. Its last day becomes Thursday, December 31, 2026, so it stops applying today. It stays in the list.',
      button: 'End change',
      pending: 'Ending...',
    });
  });

  test.each([
    [change(), `Closed, on ${NEW_YEAR}: New Year's Day.`],
    [
      change({ endsOn: '2027-01-02' }),
      `Closed, from ${NEW_YEAR} to Saturday, January 2, 2027: New Year's Day.`,
    ],
    [change({ endsOn: null }), `Closed, from ${NEW_YEAR}, until further notice: New Year's Day.`],
  ])('Remove says when', (one, start) => {
    expect(askText(one, 'remove', '2026-12-26').message).toBe(
      `${start} It will be taken off the list and calendar, and will no longer affect those dates.`,
    );
  });

  test.each([
    ['stale', 'Nothing was changed', 'Someone else changed this. Reload and check before saving again.', 'Reload'],
    ['out_of_date', 'Nothing was changed', 'This change is no longer as shown. Reload and check.', 'Reload'],
    ['unavailable', 'Not confirmed', 'We could not confirm that this was done. Check your connection, then try again.', 'Try again'],
    ['internal', 'Nothing was changed', 'We could not complete that request. Reference code: ABC', 'Try again'],
    ['rate_limited', 'Nothing was changed', 'Too many requests were sent. Wait a little, then try again.', 'Try again'],
  ] as const)('AC-30 %s', (kind, title, message, button) => {
    expect(refusedAction({ kind, reference: 'ABC' })).toEqual({ title, message, button });
  });

  test.each(['internal', 'rate_limited'] as const)(
    'AC-30 %s after a lost answer claims nothing',
    (kind) => {
      expect(refusedAction({ kind, reference: 'ABC' }, true).title).toBe('Not confirmed');
    },
  );
});
