// Words shared by the opening hours screens (opening hours screen spec, sections 3 and 4).

import type { DatedChangeType, LocalDate, LocalTime, OpeningDay } from '../../../shared/api.ts';
import { formatTime } from '../../../shared/hours.ts';

export const HOURS_PATH = '/admin/hours';

export const TYPE_WORDS: Record<DatedChangeType, string> = {
  closed: 'Closed',
  special_hours: 'Special hours',
  partial_closure: 'Closed part of day',
};

/** The state of a day on the calendar: the word, and the letter used on phones. */
export const STATE_WORDS: Record<OpeningDay['state'], { word: string; letter: string }> = {
  open: { word: 'Open', letter: '' },
  special: { word: 'Special', letter: 'S' },
  part_closed: { word: 'Part closed', letter: 'P' },
  closed: { word: 'Closed', letter: 'C' },
};

/** "1:00 PM to 11:00 PM". With `noteMidnight`, for selects and summaries. */
export const rangeText = (from: LocalTime, to: LocalTime, noteMidnight = false) =>
  `${formatTime(from, noteMidnight)} to ${formatTime(to, noteMidnight)}`;

/** "1:00 PM to 4:00 PM and 6:00 PM to 11:00 PM". */
export function rangesText(open: OpeningDay['open']): string {
  const all = open.map(({ from, to }) => rangeText(from, to));
  const last = all.pop() ?? '';
  return all.length ? `${all.join(', ')} and ${last}` : last;
}

/** The date before or after. A calendar date only: counted in UTC, never in local time. */
export function addDays(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + days)).toISOString().slice(0, 10);
}
