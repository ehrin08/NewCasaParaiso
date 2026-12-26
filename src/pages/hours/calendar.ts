// What the month calendar says, and the month and page kept in the address (opening hours
// screen spec, sections 2, 4.2 and 4.3). The state and open times of a day come from the
// server only.

import type { LocalDate, OpeningDay } from '../../../shared/api.ts';
import { formatDate, isLocalMonth } from '../../../shared/hours.ts';
import { addDays, rangesText, STATE_WORDS } from './words.ts';

export function addMonths(month: string, step: number): string {
  const [year, number] = month.split('-').map(Number);
  const count = year! * 12 + number! - 1 + step;
  return `${Math.floor(count / 12)}-${String((count % 12) + 1).padStart(2, '0')}`;
}

export interface Address {
  month: string;
  page: number;
}

/** A value that is not valid, or a past month, is ignored. */
export function readAddress(search: URLSearchParams, current: string): Address {
  const month = search.get('month');
  const page = search.get('page') ?? '';
  return {
    month: isLocalMonth(month) && month > current ? month : current,
    page: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
  };
}

/** Defaults are left out. */
export function writeAddress({ month, page }: Address, current: string): string {
  const search = new URLSearchParams({
    ...(month !== current && { month }),
    ...(page > 1 && { page: String(page) }),
  }).toString();
  return search && `?${search}`;
}

/** A reason, ended with a full stop unless it has its own. */
export const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** The one sentence a screen reader hears for a cell. `day` is absent for a past date. */
export function cellSentence(date: LocalDate, today: LocalDate, day: OpeningDay | undefined) {
  if (date < today) return `${formatDate(date)}. Past.`;
  const parts = [`${formatDate(date)}${date === today ? ', today' : ''}.`];
  if (day) {
    if (day.state === 'closed') parts.push('Closed.');
    else if (day.state !== 'open') parts.push(`${STATE_WORDS[day.state].word}.`);
    if (day.state !== 'closed') parts.push(`Open ${rangesText(day.open)}.`);
    if (day.state !== 'open') parts.push(`Reason: ${sentence(day.reasons.join('; '))}`);
  }
  return parts.join(' ');
}

/** The changed days of a month, days that are alike and next to each other as one. */
export function changedDays(days: OpeningDay[]) {
  const entries: { first: LocalDate; last: LocalDate; what: string }[] = [];
  for (const day of days) {
    if (day.state === 'open') continue;
    const what = [
      STATE_WORDS[day.state].word,
      rangesText(day.open),
      day.reasons.join('; '),
    ]
      .filter(Boolean)
      .join('. ');
    const before = entries.at(-1);
    if (before && before.what === what && addDays(before.last, 1) === day.date) {
      before.last = day.date;
    } else entries.push({ first: day.date, last: day.date, what });
  }
  return entries.map(({ first, last, what }) => ({
    key: first,
    when: first === last ? formatDate(first) : `${formatDate(first)} to ${formatDate(last)}`,
    what,
  }));
}
