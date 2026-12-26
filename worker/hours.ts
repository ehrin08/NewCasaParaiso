// The opening hours requests: design 0005, section 7. The database checks the account and
// the role, decides today, and holds every rule. Reasons, dates and bodies are never logged.
import type { Context, Hono } from 'hono';
import type {
  DatedChange,
  OpeningDay,
  OpeningDays,
  OpeningHours,
  PartClosureCheck,
  UsualHours,
} from '../shared/api.ts';
import {
  checkNewDatedChange,
  checkUsualHours,
  isLocalDate,
  isLocalMonth,
  isLocalTime,
  isRequestKey,
  PAST_DATE,
  TOO_FAR,
  type HoursFields,
} from '../shared/hours.ts';
import { errorResponse, ROUTES } from './errors.ts';
import {
  bearerToken,
  limitBody,
  readId,
  readObject,
  requireJson,
  requireToken,
} from './request.ts';
import { callApiFunction, type ApiFunction, type ApiResult, type Bindings } from './supabase.ts';

type App = Hono<{ Bindings: Bindings }>;
type AppContext = Context<{ Bindings: Bindings }>;
type Body = Record<string, unknown>;
type Parameters = Record<string, unknown>;
type Refused = Extract<ApiResult, { ok: false }>;

// Every key each writing request may hold. Anything else is refused.
const USUAL_KEYS = new Set(['version', 'opensAt', 'closesAt', 'cleaningGapMinutes']);
const NEW_CHANGE_KEYS = new Set([
  'requestKey',
  'type',
  'startsOn',
  'endsOn',
  'startTime',
  'endTime',
  'reason',
]);
const NO_KEYS: ReadonlySet<string> = new Set();

// The database's refusals that belong under a field of the "Add a change" form.
const DATE_FIELDS: Partial<Record<NonNullable<Refused['reason']>, HoursFields>> = {
  past_date: { startsOn: PAST_DATE },
  first_too_far: { startsOn: TOO_FAR },
  last_too_far: { endsOn: TOO_FAR },
};

// Reading the database's answers. Each returns a new object holding only the contract's
// keys, or null if the database did not answer as promised.

const isObject = (value: unknown): value is Body =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isWhole = (value: unknown, from: number, to: number): value is number =>
  Number.isInteger(value) && (value as number) >= from && (value as number) <= to;

function readList<T>(data: unknown, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(data)) return null;
  const items = data.map(read);
  return items.includes(null) ? null : (items as T[]);
}

function readUsual(data: unknown): UsualHours | null {
  if (!isObject(data)) return null;
  const { version, opensAt, closesAt, cleaningGapMinutes } = data;
  if (!isWhole(version, 1, 2147483647) || !isWhole(cleaningGapMinutes, 0, 120)) return null;
  if (!isLocalTime(opensAt, 'start') || !isLocalTime(closesAt, 'end')) return null;
  return { version, opensAt, closesAt, cleaningGapMinutes };
}

function readChange(data: unknown): DatedChange | null {
  if (!isObject(data)) return null;
  const { id, type, startsOn, endsOn, startTime, endTime, reason, action } = data;
  if (!isWhole(id, 1, Number.MAX_SAFE_INTEGER) || typeof reason !== 'string') return null;
  if (type !== 'closed' && type !== 'special_hours' && type !== 'partial_closure') return null;
  if (!isLocalDate(startsOn) || (endsOn !== null && !isLocalDate(endsOn))) return null;
  if (startTime !== null && !isLocalTime(startTime, 'start')) return null;
  if (endTime !== null && !isLocalTime(endTime, 'end')) return null;
  // Times belong to every type but a closure.
  if ((startTime === null) !== (type === 'closed') || (endTime === null) !== (type === 'closed')) {
    return null;
  }
  if (action !== null && action !== 'end' && action !== 'remove') return null;
  return { id, type, startsOn, endsOn, startTime, endTime, reason, action };
}

function readHours(data: unknown): OpeningHours | null {
  if (!isObject(data)) return null;
  const { today, lastDate } = data;
  const usual = readUsual(data.usual);
  const changes = readList(data.changes, readChange);
  if (!isLocalDate(today) || !isLocalDate(lastDate) || !usual || !changes) return null;
  return { today, lastDate, usual, changes };
}

function readRange(data: unknown): OpeningDay['open'][number] | null {
  if (!isObject(data)) return null;
  const { from, to } = data;
  return isLocalTime(from, 'start') && isLocalTime(to, 'end') ? { from, to } : null;
}

function readDay(data: unknown): OpeningDay | null {
  if (!isObject(data)) return null;
  const { date, state, reasons } = data;
  const open = readList(data.open, readRange);
  if (!isLocalDate(date) || !open) return null;
  if (state !== 'open' && state !== 'special' && state !== 'part_closed' && state !== 'closed') {
    return null;
  }
  if (!Array.isArray(reasons) || !reasons.every((reason) => typeof reason === 'string')) {
    return null;
  }
  return { date, state, open, reasons };
}

function readDays(data: unknown): OpeningDays | null {
  if (!isObject(data)) return null;
  const { today } = data;
  const days = readList(data.days, readDay);
  return isLocalDate(today) && days ? { today, days } : null;
}

function readPartClosure(data: unknown): PartClosureCheck | null {
  if (!isObject(data) || typeof data.closesOpenTime !== 'boolean') return null;
  return { closesOpenTime: data.closesOpenTime };
}

// The requests.

/** The address's parameters, or null if one is unknown or given twice. */
function readQuery(c: AppContext, keys: readonly string[]): Partial<Record<string, string>> | null {
  const query = new URL(c.req.url).searchParams;
  const names = [...query.keys()];
  if (new Set(names).size !== names.length || !names.every((name) => keys.includes(name))) {
    return null;
  }
  return Object.fromEntries(query);
}

/** Calls a function that only reads. */
async function read(
  c: AppContext,
  name: ApiFunction,
  parameters: Parameters,
  reader: (data: unknown) => object | null,
) {
  const result = await callApiFunction(c.env, name, parameters, bearerToken(c));
  if (!result.ok) {
    // The database refusing the address's values is a broken request, never a form's
    // `invalid`. "Not found" is not an answer these have.
    if (result.code === 'invalid') return errorResponse(c, 'bad_request');
    return errorResponse(c, result.code === 'not_found' ? 'internal' : result.code);
  }
  const value = reader(result.data);
  return value ? c.json(value) : errorResponse(c, 'internal');
}

/** Calls a function that saves. Each answers with the opening hours as they now are. */
async function save(c: AppContext, name: ApiFunction, parameters: Parameters, status: 200 | 201) {
  const result = await callApiFunction(c.env, name, parameters, bearerToken(c));
  if (!result.ok) {
    // Only adding sends dates that the person typed.
    const fields =
      name === 'add_hour_rule' && result.reason ? DATE_FIELDS[result.reason] : undefined;
    if (fields) return errorResponse(c, 'invalid', { fields });
    const unexpected = result.code === 'invalid' || result.code === 'not_found';
    return errorResponse(c, unexpected ? 'internal' : result.code);
  }
  const hours = readHours(result.data);
  return hours ? c.json<OpeningHours>(hours, status) : errorResponse(c, 'internal');
}

/** POST .../end and .../remove: the id in the address and an empty object. */
async function act(c: AppContext, name: ApiFunction) {
  const id = readId(c);
  if (id === null) return errorResponse(c, 'not_found');
  if (!(await readObject(c, NO_KEYS))) return errorResponse(c, 'bad_request');
  return save(c, name, { p_id: id }, 200);
}

// The database parameters are written out one by one: a body or a query is never passed on.
export function hoursRoutes(app: App) {
  app.get(ROUTES.hours, requireToken, (c) => read(c, 'get_opening_hours', {}, readHours));

  app.get(ROUTES.hoursDays, requireToken, (c) => {
    const month = readQuery(c, ['month'])?.month;
    if (!isLocalMonth(month)) return errorResponse(c, 'bad_request');
    return read(c, 'get_opening_days', { p_month: `${month}-01` }, readDays);
  });

  app.get(ROUTES.hoursPartClosure, requireToken, (c) => {
    const query = readQuery(c, ['from', 'to', 'start', 'end']);
    if (!query) return errorResponse(c, 'bad_request');
    const { from, to, start, end } = query;
    if (!isLocalDate(from) || (to !== undefined && !isLocalDate(to))) {
      return errorResponse(c, 'bad_request');
    }
    if (!isLocalTime(start, 'start') || !isLocalTime(end, 'end')) {
      return errorResponse(c, 'bad_request');
    }
    // Their order is left to the database, which refuses it with the rest of the range.
    const parameters = {
      p_starts_on: from,
      p_ends_on: to ?? null,
      p_start_time: start,
      p_end_time: end,
    };
    return read(c, 'check_part_closure', parameters, readPartClosure);
  });

  app.put(ROUTES.hoursUsual, requireToken, requireJson, limitBody, async (c) => {
    const body = await readObject(c, USUAL_KEYS);
    // A version cannot be marked on a form, so a wrong one is a broken request.
    if (!body || !isWhole(body.version, 1, 2147483647)) return errorResponse(c, 'bad_request');
    const checked = checkUsualHours(body);
    if (!checked.ok) return errorResponse(c, 'invalid', { fields: checked.fields });
    const { version, opensAt, closesAt, cleaningGapMinutes } = checked.value;
    const parameters = {
      p_version: version,
      p_opens_at: opensAt,
      p_closes_at: closesAt,
      p_turnaround_minutes: cleaningGapMinutes,
    };
    return save(c, 'save_usual_hours', parameters, 200);
  });

  app.post(ROUTES.hoursChanges, requireToken, requireJson, limitBody, async (c) => {
    const body = await readObject(c, NEW_CHANGE_KEYS);
    if (!body || !isRequestKey(body.requestKey)) return errorResponse(c, 'bad_request');
    // No limits: only the database knows today.
    const checked = checkNewDatedChange(body);
    if (!checked.ok) return errorResponse(c, 'invalid', { fields: checked.fields });
    const { value } = checked;
    const parameters = {
      p_request_key: value.requestKey,
      p_type: value.type,
      p_starts_on: value.startsOn,
      p_ends_on: value.endsOn,
      p_start_time: value.startTime,
      p_end_time: value.endTime,
      p_reason: value.reason,
    };
    return save(c, 'add_hour_rule', parameters, 201);
  });

  app.post(ROUTES.hoursEnd, requireToken, requireJson, limitBody, (c) =>
    act(c, 'end_hour_rule'),
  );
  app.post(ROUTES.hoursRemove, requireToken, requireJson, limitBody, (c) =>
    act(c, 'remove_hour_rule'),
  );
}
