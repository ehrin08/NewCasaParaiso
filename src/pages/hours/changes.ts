// The list of dated changes, and what End and Remove say (opening hours screen spec,
// sections 4.3 and 8).

import type { DatedChange, LocalDate } from '../../../shared/api.ts';
import { formatDate } from '../../../shared/hours.ts';
import { problemAlert } from '../../app/alerts.ts';
import { sentence } from './calendar.ts';
import { addDays, rangeText, TYPE_WORDS } from './words.ts';

export const PAGE_SIZE = 15;

export function dateLines({ startsOn, endsOn }: DatedChange): string[] {
  if (endsOn === null) return [`From ${formatDate(startsOn)}`, 'Until further notice'];
  if (endsOn === startsOn) return [formatDate(startsOn)];
  return [`${formatDate(startsOn)} to ${formatDate(endsOn)}`];
}

export const timesText = ({ startTime, endTime }: DatedChange) =>
  startTime && endTime ? rangeText(startTime, endTime) : 'All day';

export function statusOf({ startsOn, endsOn }: DatedChange, today: LocalDate) {
  if (endsOn !== null && endsOn < today) return 'Past';
  return startsOn > today ? 'Coming' : 'Now';
}

export function pageOfChanges(changes: DatedChange[], wanted: number) {
  const pages = Math.max(1, Math.ceil(changes.length / PAGE_SIZE));
  const page = Math.min(wanted, pages);
  const rows = changes.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const first = changes.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  return { rows, page, pages, total: changes.length, first, last: first + rows.length - 1 };
}

export const countLine = ({ first, last, total }: ReturnType<typeof pageOfChanges>) =>
  `Showing ${first} to ${last} of ${total} change${total === 1 ? '' : 's'}`;

/** "on {date}", "from {first} to {last}" or "from {first}, until further notice". */
export function whenText(startsOn: LocalDate, endsOn: LocalDate | null): string {
  if (endsOn === null) return `from ${formatDate(startsOn)}, until further notice`;
  if (endsOn === startsOn) return `on ${formatDate(startsOn)}`;
  return `from ${formatDate(startsOn)} to ${formatDate(endsOn)}`;
}

export type Action = 'end' | 'remove';

export function askText(change: DatedChange, action: Action, today: LocalDate) {
  const type = TYPE_WORDS[change.type];
  if (action === 'end') {
    return {
      title: 'End this change?',
      message: `${type}, from ${formatDate(change.startsOn)}: ${sentence(change.reason)} Its last day becomes ${formatDate(addDays(today, -1))}, so it stops applying today. It stays in the list.`,
      button: 'End change',
      pending: 'Ending...',
    };
  }
  return {
    title: 'Remove this change?',
    message: `${type}, ${whenText(change.startsOn, change.endsOn)}: ${sentence(change.reason)} It will be taken off the list and calendar, and will no longer affect those dates.`,
    button: 'Remove change',
    pending: 'Removing...',
  };
}

export const STALE = 'Someone else changed this. Reload and check before saving again.';
export const OUT_OF_DATE = 'This change is no longer as shown. Reload and check.';

/**
 * What the dialog says when End or Remove is refused or its answer is lost. `unsure`: an
 * answer was lost on the way here, so the change may have happened.
 */
export function refusedAction(result: { kind: string; reference: string }, unsure = false) {
  const nothing = (message: string, button: 'Reload' | 'Try again') => ({
    title: 'Nothing was changed',
    message,
    button,
  });
  if (result.kind === 'stale') return nothing(STALE, 'Reload');
  if (result.kind === 'out_of_date') return nothing(OUT_OF_DATE, 'Reload');
  if (result.kind === 'unavailable') {
    return {
      title: 'Not confirmed',
      message:
        'We could not confirm that this was done. Check your connection, then try again.',
      button: 'Try again' as const,
    };
  }
  const problem =
    result.kind === 'rate_limited'
      ? problemAlert({ kind: 'rate_limited' })
      : problemAlert({ kind: 'internal', reference: result.reference });
  const refusal = nothing(problem.lines.join(' '), 'Try again');
  return unsure ? { ...refusal, title: 'Not confirmed' } : refusal;
}
