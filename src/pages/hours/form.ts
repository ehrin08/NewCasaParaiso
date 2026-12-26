// The values of the two opening hours forms: what they start with, what is sent, and what the
// summaries say (opening hours screen spec, sections 5 and 6). The field rules and their
// words are in shared/hours.ts.

import type { HoursField, NewDatedChange, UsualHours } from '../../../shared/api.ts';
import { cleanName } from '../../../shared/catalogue.ts';
import {
  checkNewDatedChange,
  checkUsualHours,
  type DateLimits,
  formatTime,
  type HoursFields,
} from '../../../shared/hours.ts';
import type { PartClosureQuestion } from '../../auth/api.ts';
import { whenText } from './changes.ts';
import { rangeText } from './words.ts';

/** Every half hour of a day, "00:00" to "24:00". */
const HALF_HOURS = Array.from(
  { length: 49 },
  (_, n) => `${String(Math.floor(n / 2)).padStart(2, '0')}:${n % 2 ? '30' : '00'}`,
);
const choice = (time: string): [string, string] => [time, formatTime(time, true)];
export const OPENING_TIMES = HALF_HOURS.slice(0, -1).map(choice);
export const CLOSING_TIMES = HALF_HOURS.slice(1).map(choice);

// --- Usual hours ---

export type UsualField = 'opensAt' | 'closesAt' | 'cleaningGapMinutes';
export type UsualValues = Record<UsualField, string>;

export const valuesOfUsual = (usual: UsualHours): UsualValues => ({
  opensAt: usual.opensAt,
  closesAt: usual.closesAt,
  cleaningGapMinutes: String(usual.cleaningGapMinutes),
});

function checkUsual(values: UsualValues, version: number) {
  const gap = values.cleaningGapMinutes.trim();
  return checkUsualHours({
    version,
    opensAt: values.opensAt,
    closesAt: values.closesAt,
    cleaningGapMinutes: /^\d+$/.test(gap) ? Number(gap) : null,
  });
}

export function usualErrors(values: UsualValues): HoursFields {
  const checked = checkUsual(values, 1);
  return checked.ok ? {} : checked.fields;
}

export function usualBody(values: UsualValues, version: number) {
  const checked = checkUsual(values, version);
  return checked.ok ? checked.value : null;
}

export function usualSummary(values: UsualValues): string {
  const body = usualBody(values, 1);
  if (!body) return 'Fix the marked field to see what will happen.';
  const gap = body.cleaningGapMinutes;
  return `The spa will be open from ${formatTime(body.opensAt, true)} to ${formatTime(body.closesAt, true)} every day, with a cleaning gap of ${gap} minute${gap === 1 ? '' : 's'}. Closures and special hours still apply.`;
}

// --- Add a change ---

export type ChangeField = Exclude<HoursField, UsualField> | 'howLong';
export type ChangeValues = Record<ChangeField, string>;

/** In screen order, which decides where focus goes. `howLong`: "day", "until" or "forever". */
export const blankChange = (): ChangeValues => ({
  type: '',
  startsOn: '',
  howLong: 'day',
  endsOn: '',
  startTime: '',
  endTime: '',
  reason: '',
});

export const takesTimes = (type: string) => type === 'special_hours' || type === 'partial_closure';

function shows(field: ChangeField, values: ChangeValues) {
  if (field === 'endsOn') return values.howLong === 'until';
  if (field === 'startTime' || field === 'endTime') return takesTimes(values.type);
  return true;
}

const lastDateOf = (values: ChangeValues) =>
  values.howLong === 'forever' ? null : values.howLong === 'day' ? values.startsOn : values.endsOn;

// Only to run the field checks before there is anything to send.
const NO_KEY = '00000000-0000-4000-8000-000000000000';

function checkChange(values: ChangeValues, requestKey: string, limits: DateLimits) {
  const timed = takesTimes(values.type);
  return checkNewDatedChange(
    {
      requestKey,
      type: values.type,
      startsOn: values.startsOn,
      endsOn: lastDateOf(values),
      startTime: timed ? values.startTime : null,
      endTime: timed ? values.endTime : null,
      reason: values.reason,
    },
    limits,
  );
}

/** The message of every wrong field that is on the screen, in screen order. */
export function changeErrors(values: ChangeValues, limits: DateLimits) {
  const checked = checkChange(values, NO_KEY, limits);
  const found: Partial<Record<ChangeField, string>> = {};
  if (checked.ok) return found;
  for (const field of Object.keys(blankChange()) as ChangeField[]) {
    const message = field === 'howLong' ? undefined : checked.fields[field];
    if (message && shows(field, values)) found[field] = message;
  }
  return found;
}

export function changeBody(
  values: ChangeValues,
  requestKey: string,
  limits?: DateLimits,
): NewDatedChange | null {
  const checked = checkChange(
    values,
    requestKey,
    limits ?? { today: '0000-01-01', lastDate: '9999-12-31' },
  );
  return checked.ok ? checked.value : null;
}

/** The change as far as the summary needs it: everything but the reason. */
const described = (values: ChangeValues, limits: DateLimits) =>
  changeBody({ ...values, reason: 'x' }, NO_KEY, limits);

export function changeSummary(values: ChangeValues, limits: DateLimits, usual: UsualHours): string {
  const change = described(values, limits);
  if (!change) return 'Choose the type, dates and times to see what will happen.';
  const { type, startsOn, endsOn, startTime, endTime } = change;
  const when = whenText(startsOn, endsOn);
  let text: string;
  if (type === 'closed') text = `The spa will be closed ${when}.`;
  else if (type === 'special_hours') {
    text = `The opening hours ${when} will be ${rangeText(startTime!, endTime!, true)}, instead of the usual ${rangeText(usual.opensAt, usual.closesAt, true)}. Any closure on the same dates still applies.`;
  } else {
    const each = endsOn === startsOn ? '' : 'each day ';
    text = `The spa will be closed from ${rangeText(startTime!, endTime!, true)} ${each}${when}.`;
  }
  return startsOn === limits.today ? `${text} This starts today.` : text;
}

/** What to ask the server about a part-day closure (R23), once its dates and times are right. */
export function partQuestion(
  values: ChangeValues,
  limits: DateLimits,
): PartClosureQuestion | null {
  const change = values.type === 'partial_closure' ? described(values, limits) : null;
  if (!change) return null;
  return {
    from: change.startsOn,
    to: change.endsOn,
    start: change.startTime!,
    end: change.endTime!,
  };
}

export const reasonShown = (values: ChangeValues) => cleanName(values.reason);

export const isChanged = <Values extends Record<string, string>>(values: Values, start: Values) =>
  Object.keys(start).some((field) => values[field] !== start[field]);
