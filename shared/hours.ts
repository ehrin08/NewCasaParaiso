// Opening hours field rules and the words for dates and times, used by the screens and by the
// Worker: design 0005, sections 2 and 9. The messages are those of the screen spec, sections
// 5 and 6.2. The database holds the same rules and is the real guard; only it knows today.
// Dates and times are plain Manila text and never go through the device's time zone.
import type {
  DatedChangeType,
  HoursField,
  LocalDate,
  LocalTime,
  NewDatedChange,
  UsualHoursChange,
} from './api.ts';
import { cleanName, LETTER_OR_DIGIT } from './catalogue.ts';

export type HoursFields = Partial<Record<HoursField, string>>;

/** `fields` is empty when only the version or the request key, which no form shows, is wrong. */
export type CheckedHours<T> = { ok: true; value: T } | { ok: false; fields: HoursFields };

/** As the server gave them in `OpeningHours`. */
export interface DateLimits {
  today: LocalDate;
  lastDate: LocalDate;
}

type Input = Record<string, unknown>;

const REASON_LIMIT = 255;
const GAP_LIMIT = 120;
const VERSION_LIMIT = 2147483647;

const HALF_HOUR = 'Choose a time on the hour or half hour.';
/** Also for the database's refusals of the same kind. */
export const PAST_DATE = 'Choose today or a later date.';
export const TOO_FAR = 'Choose a date within the next two years.';
// For a value our own forms cannot send. The screen spec has no words for it.
const WRONG_VALUE = 'Check this field.';

// `$` without the m flag matches only at the very end, so these are whole-text patterns.
const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const DATE = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const START_TIME = /^([01]\d|2[0-3]):(00|30)$/;
const END_TIME = /^(00:30|(0[1-9]|1\d|2[0-3]):(00|30)|24:00)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The years the app takes. The patterns above already hold them to 2000 to 2099.
const FIRST_YEAR = 2026;
const inYears = (text: string) => Number(text.slice(0, 4)) >= FIRST_YEAR;

/** Midnight UTC of a date: only a way to count days and name them. */
function utc(date: LocalDate): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** A real date from 2026 to 2099, written "2027-01-01". So not 30 February. */
export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string' || !DATE.test(value) || !inYears(value)) return false;
  return utc(value).getUTCDate() === Number(value.slice(8));
}

/** A month written "2027-01". */
export function isLocalMonth(value: unknown): value is string {
  return typeof value === 'string' && MONTH.test(value) && inYears(value);
}

/** A time on the hour or half hour. Only an end may be "24:00", and it is never "00:00". */
export function isLocalTime(value: unknown, as: 'start' | 'end'): value is LocalTime {
  return typeof value === 'string' && (as === 'start' ? START_TIME : END_TIME).test(value);
}

export function isRequestKey(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/**
 * The problems of a start and an end. "00:00" as an end is a time of the right shape in the
 * wrong order, so it gets the message about order.
 */
function timeProblems(start: unknown, end: unknown, order: string) {
  const startProblem = isLocalTime(start, 'start') ? null : HALF_HOUR;
  let endProblem = isLocalTime(end, 'end') || end === '00:00' ? null : HALF_HOUR;
  // Text of the same shape compares as the times do.
  if (!startProblem && !endProblem && (end as string) <= (start as string)) endProblem = order;
  return { startProblem, endProblem };
}

export function checkUsualHours(input: Input): CheckedHours<UsualHoursChange> {
  const { version, opensAt, closesAt, cleaningGapMinutes: gap } = input;
  const fields: HoursFields = {};
  const { startProblem, endProblem } = timeProblems(
    opensAt,
    closesAt,
    'The closing time must be after the opening time.',
  );
  if (startProblem) fields.opensAt = startProblem;
  if (endProblem) fields.closesAt = endProblem;
  if (!Number.isInteger(gap) || (gap as number) < 0 || (gap as number) > GAP_LIMIT) {
    fields.cleaningGapMinutes = `Enter a gap from 0 to ${GAP_LIMIT} minutes.`;
  }
  const versionOk =
    Number.isInteger(version) && (version as number) >= 1 && (version as number) <= VERSION_LIMIT;
  if (!versionOk || Object.keys(fields).length > 0) return { ok: false, fields };
  return {
    ok: true,
    value: {
      version: version as number,
      opensAt: opensAt as LocalTime,
      closesAt: closesAt as LocalTime,
      cleaningGapMinutes: gap as number,
    },
  };
}

function checkDates(input: Input, fields: HoursFields, limits?: DateLimits): void {
  const { startsOn, endsOn } = input;
  if (!isLocalDate(startsOn)) fields.startsOn = 'Choose the first date.';
  else if (limits && startsOn < limits.today) fields.startsOn = PAST_DATE;
  else if (limits && startsOn > limits.lastDate) fields.startsOn = TOO_FAR;

  // null is "until further notice".
  if (endsOn === null) return;
  if (!isLocalDate(endsOn)) fields.endsOn = 'Choose the last date.';
  else if (isLocalDate(startsOn) && endsOn < startsOn) {
    fields.endsOn = 'The last date cannot be before the first date.';
  } else if (limits && endsOn > limits.lastDate) fields.endsOn = TOO_FAR;
}

function checkTimes(input: Input, type: DatedChangeType, fields: HoursFields): void {
  const { startTime, endTime } = input;
  if (type === 'closed') {
    if (startTime !== null) fields.startTime = WRONG_VALUE;
    if (endTime !== null) fields.endTime = WRONG_VALUE;
    return;
  }
  const { startProblem, endProblem } = timeProblems(
    startTime,
    endTime,
    'The end time must be after the start time.',
  );
  const missing = (value: unknown) => value === undefined || value === null || value === '';
  if (startProblem) fields.startTime = missing(startTime) ? 'Choose a start time.' : startProblem;
  if (endProblem) fields.endTime = missing(endTime) ? 'Choose an end time.' : endProblem;
}

/**
 * `limits` marks past and too distant dates at once, on the form. The Worker passes none and
 * leaves that to the database, which has the only clock that counts.
 */
export function checkNewDatedChange(
  input: Input,
  limits?: DateLimits,
): CheckedHours<NewDatedChange> {
  const { requestKey, type } = input;
  const fields: HoursFields = {};
  const knownType =
    type === 'closed' || type === 'special_hours' || type === 'partial_closure' ? type : null;
  if (!knownType) fields.type = 'Choose a type of change.';
  checkDates(input, fields, limits);
  if (knownType) checkTimes(input, knownType, fields);

  const reason = typeof input.reason === 'string' ? cleanName(input.reason) : '';
  if (!LETTER_OR_DIGIT.test(reason)) fields.reason = 'Enter a reason.';
  // Characters as the database counts them.
  else if ([...reason].length > REASON_LIMIT) {
    fields.reason = `Use ${REASON_LIMIT} characters or fewer.`;
  }

  if (!isRequestKey(requestKey) || !knownType || Object.keys(fields).length > 0) {
    return { ok: false, fields };
  }
  return {
    ok: true,
    value: {
      requestKey,
      type: knownType,
      startsOn: input.startsOn as LocalDate,
      endsOn: input.endsOn as LocalDate | null,
      startTime: input.startTime as LocalTime | null,
      endTime: input.endTime as LocalTime | null,
      reason,
    },
  };
}

const DATE_WORDS = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' });
const MONTH_WORDS = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Friday, January 1, 2027". Takes a valid date. */
export function formatDate(date: LocalDate): string {
  return DATE_WORDS.format(utc(date));
}

/** "January 2027". Takes a valid month. */
export function formatMonth(month: string): string {
  return MONTH_WORDS.format(utc(`${month}-01`));
}

/**
 * "1:00 PM". Both "00:00" and "24:00" are "12:00 AM". With `noteMidnight`, for selects and
 * summaries, "24:00" is "12:00 AM (midnight)".
 */
export function formatTime(time: LocalTime, noteMidnight = false): string {
  const [hour, minutes] = time.split(':');
  const hours = Number(hour) % 24;
  const words = `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
  return noteMidnight && time === '24:00' ? `${words} (midnight)` : words;
}

/** The weeks of a month, Sunday first. null is a blank cell outside the month. */
export function monthGrid(month: string): (LocalDate | null)[][] {
  const first = utc(`${month}-01`);
  const blanks = first.getUTCDay();
  // Day 0 of the next month is the last day of this one.
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((blanks + days) / 7) * 7 }, (_, index) => {
    const day = index - blanks + 1;
    return day >= 1 && day <= days ? `${month}-${String(day).padStart(2, '0')}` : null;
  });
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}
