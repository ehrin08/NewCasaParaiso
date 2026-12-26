// The opening hours requests: design 0005, section 7.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type {
  ApiError,
  ErrorCode,
  OpeningDays,
  OpeningHours,
  PartClosureCheck,
} from '../../shared/api.ts';
import app from '../../worker/index.ts';
import { ROUTES } from '../../worker/errors.ts';
import { get, json, PUBLISHABLE_KEY, send, standIn, SUPABASE_URL, TOKEN } from './stand-in.ts';

let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const KEY = '3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b12';
const REASON = 'Private Made Up Reason';

const USUAL = { version: 3, opensAt: '13:00', closesAt: '24:00', cleaningGapMinutes: 15 };
const CLOSED = {
  id: 7,
  type: 'closed',
  startsOn: '2027-01-01',
  endsOn: null,
  startTime: null,
  endTime: null,
  reason: REASON,
  action: 'remove',
} as const;
const PART = {
  id: 8,
  type: 'partial_closure',
  startsOn: '2026-12-01',
  endsOn: '2026-12-01',
  startTime: '18:00',
  endTime: '24:00',
  reason: 'Over',
  action: null,
} as const;
const HOURS: OpeningHours = {
  today: '2026-12-26',
  lastDate: '2028-12-26',
  usual: USUAL,
  changes: [CLOSED, PART],
};
const DAYS: OpeningDays = {
  today: '2026-12-26',
  days: [
    { date: '2027-01-01', state: 'closed', open: [], reasons: [REASON] },
    {
      date: '2027-01-02',
      state: 'part_closed',
      open: [
        { from: '13:00', to: '16:00' },
        { from: '18:00', to: '24:00' },
      ],
      reasons: ['Repairs'],
    },
  ],
};

const newChange = {
  requestKey: KEY,
  type: 'partial_closure',
  startsOn: '2027-01-01',
  endsOn: '2027-01-05',
  startTime: '18:00',
  endTime: '24:00',
  reason: REASON,
};

interface Write {
  method: string;
  path: string;
  pattern: string;
  body: Record<string, unknown>;
  rpc: string;
  parameters: Record<string, unknown>;
  status: number;
}

const USUAL_WRITE: Write = {
  method: 'PUT',
  path: '/api/admin/hours/usual',
  pattern: '/api/admin/hours/usual',
  body: { ...USUAL },
  rpc: 'save_usual_hours',
  parameters: {
    p_version: 3,
    p_opens_at: '13:00',
    p_closes_at: '24:00',
    p_turnaround_minutes: 15,
  },
  status: 200,
};
const ADD: Write = {
  method: 'POST',
  path: '/api/admin/hours/changes',
  pattern: '/api/admin/hours/changes',
  body: newChange,
  rpc: 'add_hour_rule',
  parameters: {
    p_request_key: KEY,
    p_type: 'partial_closure',
    p_starts_on: '2027-01-01',
    p_ends_on: '2027-01-05',
    p_start_time: '18:00',
    p_end_time: '24:00',
    p_reason: REASON,
  },
  status: 201,
};
const END: Write = {
  method: 'POST',
  path: '/api/admin/hours/changes/7/end',
  pattern: '/api/admin/hours/changes/:id/end',
  body: {},
  rpc: 'end_hour_rule',
  parameters: { p_id: 7 },
  status: 200,
};
const REMOVE: Write = {
  method: 'POST',
  path: '/api/admin/hours/changes/7/remove',
  pattern: '/api/admin/hours/changes/:id/remove',
  body: {},
  rpc: 'remove_hour_rule',
  parameters: { p_id: 7 },
  status: 200,
};
const WRITES = [USUAL_WRITE, ADD, END, REMOVE];
const TABLE = WRITES.map((w) => [`${w.method} ${w.pattern}`, w] as const);

interface Read {
  path: string;
  pattern: string;
  rpc: string;
  parameters: Record<string, unknown>;
  data: object;
}

const READS: Read[] = [
  {
    path: '/api/admin/hours',
    pattern: '/api/admin/hours',
    rpc: 'get_opening_hours',
    parameters: {},
    data: HOURS,
  },
  {
    path: '/api/admin/hours/days?month=2027-01',
    pattern: '/api/admin/hours/days',
    rpc: 'get_opening_days',
    parameters: { p_month: '2027-01-01' },
    data: DAYS,
  },
  {
    path: '/api/admin/hours/part-closure?from=2027-01-01&to=2027-01-05&start=18:00&end=24:00',
    pattern: '/api/admin/hours/part-closure',
    rpc: 'check_part_closure',
    parameters: {
      p_starts_on: '2027-01-01',
      p_ends_on: '2027-01-05',
      p_start_time: '18:00',
      p_end_time: '24:00',
    },
    data: { closesOpenTime: true } satisfies PartClosureCheck,
  },
];

const write = (w: Write, body: unknown = w.body, options?: Parameters<typeof send>[3]) =>
  send(w.method, w.path, body, options);

const SECRET_TEXT = 'relation app.settings does not exist at db.example-ref.supabase.co';
const dbError = (status: number, details?: string, code = `PT${status}`) =>
  json({ code, details: details ?? null, message: SECRET_TEXT, hint: SECRET_TEXT }, status);

/** The whole answer must be the contract shape and nothing else. */
async function expectError(
  response: Response,
  status: number,
  code: ErrorCode,
  extra: object = {},
) {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  const body = JSON.parse(text) as ApiError;
  expect(body).toStrictEqual({
    error: {
      code,
      message: expect.any(String),
      reference: expect.stringMatching(/^[A-HJ-NP-Z2-9]{8}$/),
      ...extra,
    },
  });
  expect(response.headers.get('X-Reference-Code')).toBe(body.error.reference);
  expect(text).not.toContain('example-ref');
  expect(text).not.toContain('app.settings');
  return body.error;
}

/** One log line with the route pattern and nothing from the request. */
function expectLog(pattern: string, status: number, code: ErrorCode, reference: string) {
  expect(log).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(log.mock.calls[0][0]))).toStrictEqual({
    reference,
    time: expect.any(String),
    route: pattern,
    status,
    code,
  });
}

test('every writing route for opening hours is tested here, and every pattern is in ROUTES', () => {
  const writing = app.routes
    .filter((route) => route.path.startsWith('/api/admin/hours'))
    .filter((route) => route.method !== 'GET')
    .map((route) => `${route.method} ${route.path}`);
  expect([...new Set(writing)].sort()).toEqual(TABLE.map(([name]) => name).sort());
  for (const { pattern } of [...WRITES, ...READS]) {
    expect(Object.values<string>(ROUTES)).toContain(pattern);
  }
});

describe.each(READS.map((r) => [r.pattern, r] as const))('GET %s', (_name, r) => {
  test('asks with the person’s own token and returns only the contract keys', async () => {
    const calls = standIn(() => json({ ...r.data, extra: 'no' }));
    const response = await get(r.path);

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(r.data);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${SUPABASE_URL}/rest/v1/rpc/${r.rpc}`);
    expect(JSON.parse(String(calls[0].init.body))).toStrictEqual(r.parameters);
    expect(calls[0].headers.get('apikey')).toBe(PUBLISHABLE_KEY);
    expect(calls[0].headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].headers.get('Content-Profile')).toBe('api');
    expect(log).not.toHaveBeenCalled();
  });

  test('without a token is 401 and asks nothing', async () => {
    const calls = standIn(() => json(r.data));
    await expectError(await get(r.path, null), 401, 'unauthenticated');
    expect(calls).toHaveLength(0);
  });

  test.each<[number, string, ErrorCode]>([
    [401, 'unauthenticated', 'unauthenticated'],
    [403, 'forbidden', 'forbidden'],
    [403, 'account_inactive', 'account_inactive'],
    [403, 'email_unverified', 'email_unverified'],
    [403, 'no_profile', 'no_profile'],
  ])('relays a %s %s', async (status, details, code) => {
    standIn(() => dbError(status, details));
    await expectError(await get(r.path), status, code);
  });

  test.each(['past_date', 'first_too_far', 'last_too_far', 'wrong_range'])(
    'a database refusal of the values (%s) is 400, never 422',
    async (details) => {
      standIn(() => dbError(422, details));
      await expectError(await get(r.path), 400, 'bad_request');
    },
  );

  test.each<[string, () => Response]>([
    ['a not-found', () => dbError(404, 'not_found')],
    ['an unknown 422 reason', () => dbError(422, 'toString')],
    ['a 422 that is not ours', () => dbError(422, 'past_date', '22023')],
    ['a wrong call', () => dbError(400, undefined, '22023')],
  ])('%s is 500', async (_what, answer) => {
    standIn(answer);
    await expectError(await get(r.path), 500, 'internal');
  });

  test('logs the route pattern and nothing from the address', async () => {
    standIn(() => dbError(403, 'forbidden'));
    const error = await expectError(await get(r.path), 403, 'forbidden');
    expectLog(r.pattern, 403, 'forbidden', error.reference);
  });
});

const hoursWith = (change: object) => ({ ...HOURS, ...change });
const usualWith = (change: object) => hoursWith({ usual: { ...USUAL, ...change } });
const changeWith = (change: object) => hoursWith({ changes: [{ ...PART, ...change }] });

const BAD_HOURS: [string, unknown][] = [
  ['null', null],
  ['a list', []],
  ['nothing', {}],
  ['no today', hoursWith({ today: undefined })],
  ['a moment as today', hoursWith({ today: '2026-12-26T00:00:00Z' })],
  ['no last date', hoursWith({ lastDate: null })],
  ['no usual hours', hoursWith({ usual: null })],
  ['a version as text', usualWith({ version: '3' })],
  ['seconds in a time', usualWith({ opensAt: '13:00:00' })],
  ['closing at 00:00', usualWith({ closesAt: '00:00' })],
  ['a gap of 121', usualWith({ cleaningGapMinutes: 121 })],
  ['database names', usualWith({ opensAt: undefined, opens_at: '13:00' })],
  ['changes not a list', hoursWith({ changes: {} })],
  ['a null change', hoursWith({ changes: [null] })],
  ['an unknown type', changeWith({ type: 'holiday' })],
  ['an id as text', changeWith({ id: '8' })],
  ['a wrong first date', changeWith({ startsOn: '2026-02-30' })],
  ['no last date key', changeWith({ endsOn: undefined })],
  ['a start of 24:00', changeWith({ startTime: '24:00' })],
  ['one time only', changeWith({ endTime: null })],
  ['no reason', changeWith({ reason: null })],
  ['an unknown action', changeWith({ action: 'edit' })],
];

test.each(BAD_HOURS)('hours with %s are 500', async (_name, data) => {
  standIn(() => json(data));
  await expectError(await get('/api/admin/hours'), 500, 'internal');
});

const dayWith = (change: object) => ({ ...DAYS, days: [{ ...DAYS.days[1], ...change }] });

test.each<[string, unknown]>([
  ['null', null],
  ['no days', { today: '2026-12-26' }],
  ['no today', { days: [] }],
  ['a null day', { today: '2026-12-26', days: [null] }],
  ['an unknown state', dayWith({ state: 'holiday' })],
  ['a wrong date', dayWith({ date: 20270102 })],
  ['open not a list', dayWith({ open: null })],
  ['a range ending at 00:00', dayWith({ open: [{ from: '13:00', to: '00:00' }] })],
  ['a range with no start', dayWith({ open: [{ to: '16:00' }] })],
  ['a null reason', dayWith({ reasons: [null] })],
])('days with %s are 500', async (_name, data) => {
  standIn(() => json(data));
  await expectError(await get('/api/admin/hours/days?month=2027-01'), 500, 'internal');
});

test.each([null, true, {}, { closesOpenTime: 'false' }])(
  'a part closure answer of %j is 500',
  async (data) => {
    standIn(() => json(data));
    await expectError(await get(READS[2].path), 500, 'internal');
  },
);

test('a range inside a day keeps only its two keys', async () => {
  const day = { ...DAYS.days[1], extra: 1, open: [{ from: '13:00', to: '16:00', extra: 1 }] };
  standIn(() => json({ today: '2026-12-26', days: [day] }));
  const response = await get('/api/admin/hours/days?month=2027-01');
  expect(((await response.json()) as OpeningDays).days[0]).toStrictEqual({
    ...DAYS.days[1],
    open: [{ from: '13:00', to: '16:00' }],
  });
});

describe('query parameters', () => {
  test('no last date is "until further notice"', async () => {
    const calls = standIn(() => json({ closesOpenTime: false }));
    const response = await get('/api/admin/hours/part-closure?from=2027-01-01&start=00:00&end=00:30');
    expect(await response.json()).toStrictEqual({ closesOpenTime: false });
    expect(JSON.parse(String(calls[0].init.body)).p_ends_on).toBeNull();
  });

  const days = '/api/admin/hours/days';
  const part = '/api/admin/hours/part-closure';
  const good = 'from=2027-01-01&start=18:00&end=19:00';

  test.each<[string, string]>([
    ['no month', days],
    ['an empty month', `${days}?month=`],
    ['month 13', `${days}?month=2027-13`],
    ['a date as the month', `${days}?month=2027-01-01`],
    ['the year 2025', `${days}?month=2025-12`],
    ['the year 2100', `${days}?month=2100-01`],
    ['a word', `${days}?month=today`],
    ['a line break at the end', `${days}?month=2027-01%0A`],
    ['two months', `${days}?month=2027-01&month=2027-02`],
    ['an unknown key', `${days}?month=2027-01&extra=1`],
    ['a prototype key', `${days}?month=2027-01&__proto__=1`],
    ['nothing', part],
    ['no first date', `${part}?start=18:00&end=19:00`],
    ['no start', `${part}?from=2027-01-01&end=19:00`],
    ['no end', `${part}?from=2027-01-01&start=18:00`],
    ['an empty last date', `${part}?${good}&to=`],
    ['30 February', `${part}?from=2027-02-30&start=18:00&end=19:00`],
    ['today', `${part}?from=today&start=18:00&end=19:00`],
    ['infinity', `${part}?${good}&to=infinity`],
    ['the year 2025', `${part}?from=2025-12-31&start=18:00&end=19:00`],
    ['the year 2100', `${part}?${good}&to=2100-01-01`],
    ['a quarter hour', `${part}?from=2027-01-01&start=18:15&end=19:00`],
    ['a zone', `${part}?from=2027-01-01&start=13:00%2B08&end=19:00`],
    ['a start of 24:00', `${part}?from=2027-01-01&start=24:00&end=24:00`],
    ['an end of 00:00', `${part}?from=2027-01-01&start=18:00&end=00:00`],
    ['now', `${part}?from=2027-01-01&start=now&end=19:00`],
    ['a line break after a time', `${part}?from=2027-01-01&start=18:00&end=19:00%0A`],
    ['two starts', `${part}?${good}&start=18:00`],
    ['a reason', `${part}?${good}&reason=x`],
  ])('%s is 400 and asks nothing: %s', async (_what, path) => {
    const calls = standIn(() => json(DAYS));
    await expectError(await get(path), 400, 'bad_request');
    expect(calls).toHaveLength(0);
  });
});

describe.each(TABLE)('%s', (_name, w) => {
  test('sends each parameter and returns the whole opening hours', async () => {
    const calls = standIn(() => json({ ...HOURS, extra: 'no' }));
    const response = await write(w);

    expect(response.status).toBe(w.status);
    expect(await response.json()).toStrictEqual(HOURS);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${SUPABASE_URL}/rest/v1/rpc/${w.rpc}`);
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init.body))).toStrictEqual(w.parameters);
    expect(calls[0].headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].headers.get('apikey')).toBe(PUBLISHABLE_KEY);
    expect(calls[0].headers.get('Content-Profile')).toBe('api');
    expect(log).not.toHaveBeenCalled();
  });

  test('refuses a missing token before reading anything', async () => {
    const calls = standIn(() => json(HOURS));
    const response = await write(w, 'not json', { token: '', type: 'text/plain' });
    await expectError(response, 401, 'unauthenticated');
    expect(calls).toHaveLength(0);
  });

  test('refuses another content type and a body over 16 KB', async () => {
    const calls = standIn(() => json(HOURS));
    const bytes = new TextEncoder().encode(JSON.stringify(w.body));
    await expectError(await write(w, bytes, { type: 'text/plain' }), 400, 'bad_request');
    const big = JSON.stringify(w.body) + ' '.repeat(16 * 1024);
    await expectError(await write(w, big), 400, 'bad_request');
    expect(calls).toHaveLength(0);
  });

  test.each([undefined, '', '{', '[]', 'null', '5'])('refuses the body %j', async (body) => {
    const calls = standIn(() => json(HOURS));
    await expectError(await send(w.method, w.path, body), 400, 'bad_request');
    expect(calls).toHaveLength(0);
  });

  test.each(['__proto__', 'constructor', 'id', 'action', 'p_id', 'created_by'])(
    'refuses the unknown key %s',
    async (key) => {
      const calls = standIn(() => json(HOURS));
      const rest = JSON.stringify(w.body).slice(1);
      const body = `{"${key}":1${rest === '}' ? '' : ','}${rest}`;
      await expectError(await write(w, body), 400, 'bad_request');
      expect(calls).toHaveLength(0);
    },
  );

  test.each<[number, string, ErrorCode]>([
    [401, 'unauthenticated', 'unauthenticated'],
    [403, 'forbidden', 'forbidden'],
    [403, 'account_inactive', 'account_inactive'],
    [403, 'email_unverified', 'email_unverified'],
    [403, 'no_profile', 'no_profile'],
    [409, 'stale', 'stale'],
    [409, 'out_of_date', 'out_of_date'],
    [409, 'hours_overlap', 'hours_overlap'],
    [409, 'already_added', 'already_added'],
  ])('relays a %s %s', async (status, details, code) => {
    standIn(() => dbError(status, details));
    await expectError(await write(w), status, code);
  });

  test.each<[string, () => Response]>([
    ['a not-found', () => dbError(404, 'not_found')],
    ['an unknown reason', () => dbError(409, 'something_new')],
    ['a reason not from PT409', () => dbError(409, 'stale', '23505')],
    ['an exclusion constraint', () => dbError(409, undefined, '23P01')],
    ['a check constraint', () => dbError(400, undefined, '23514')],
    ['an unknown 422 reason', () => dbError(422, 'something_new')],
    ['a range refusal', () => dbError(422, 'wrong_range')],
    ['a 422 that is not ours', () => dbError(422, 'past_date', '22023')],
    ['an answer that is not opening hours', () => json({})],
  ])('%s is 500', async (_what, answer) => {
    standIn(answer);
    await expectError(await write(w), 500, 'internal');
  });

  test('a busy lock or a lost connection is 503, and nothing is repeated', async () => {
    standIn(() => dbError(500, undefined, '55P03'));
    await expectError(await write(w), 503, 'unavailable');
    const calls = standIn(() => Promise.reject(new TypeError(SECRET_TEXT)));
    await expectError(await write(w), 503, 'unavailable');
    expect(calls).toHaveLength(1);
  });

  test('logs the route pattern and never the body', async () => {
    standIn(() => dbError(409, 'stale'));
    const error = await expectError(await write(w), 409, 'stale');
    expectLog(w.pattern, 409, 'stale', error.reference);
  });
});

describe.each([END, REMOVE])('$pattern', (w) => {
  test.each(['0', '-1', '1.5', '01', 'abc', '9007199254740992'])('the id %s is 404', async (id) => {
    const calls = standIn(() => json(HOURS));
    const response = await send('POST', w.pattern.replace(':id', id), {});
    await expectError(response, 404, 'not_found');
    expect(calls).toHaveLength(0);
  });

  test.each(['past_date', 'first_too_far'])('a %s refusal is not expected', async (details) => {
    standIn(() => dbError(422, details));
    await expectError(await write(w), 500, 'internal');
  });
});

describe('field rules', () => {
  test.each<[string, Write, object, object]>([
    ['closing at 1 AM', USUAL_WRITE, { closesAt: '01:00' }, { closesAt: 'The closing time must be after the opening time.' }],
    ['a quarter hour', USUAL_WRITE, { opensAt: '13:15' }, { opensAt: 'Choose a time on the hour or half hour.' }],
    ['a gap of 7.5', USUAL_WRITE, { cleaningGapMinutes: 7.5 }, { cleaningGapMinutes: 'Enter a gap from 0 to 120 minutes.' }],
    ['no type', ADD, { type: undefined }, { type: 'Choose a type of change.' }],
    ['the word today', ADD, { startsOn: 'today', endsOn: null }, { startsOn: 'Choose the first date.' }],
    ['infinity', ADD, { endsOn: 'infinity' }, { endsOn: 'Choose the last date.' }],
    ['last before first', ADD, { endsOn: '2026-12-31' }, { endsOn: 'The last date cannot be before the first date.' }],
    ['an end of 00:00', ADD, { endTime: '00:00' }, { endTime: 'The end time must be after the start time.' }],
    ['a spaces-only reason', ADD, { reason: '   ' }, { reason: 'Enter a reason.' }],
    ['a reason of 256', ADD, { reason: 'a'.repeat(256) }, { reason: 'Use 255 characters or fewer.' }],
    ['times on a closure', ADD, { type: 'closed' }, { startTime: 'Check this field.', endTime: 'Check this field.' }],
  ])('%s is 422 and asks nothing', async (_name, w, change, fields) => {
    const calls = standIn(() => json(HOURS));
    await expectError(await write(w, { ...w.body, ...change }), 422, 'invalid', { fields });
    expect(calls).toHaveLength(0);
  });

  test.each([undefined, 0, 1.5, 2147483648, '3', null])('the version %j is 400', async (version) => {
    const calls = standIn(() => json(HOURS));
    const body = { ...USUAL_WRITE.body, version, opensAt: 'x' };
    await expectError(await write(USUAL_WRITE, body), 400, 'bad_request');
    expect(calls).toHaveLength(0);
  });

  test.each([undefined, '', 'abc', 5, null])('the request key %j is 400', async (requestKey) => {
    const calls = standIn(() => json(HOURS));
    const body = { ...ADD.body, requestKey, reason: '' };
    await expectError(await write(ADD, body), 400, 'bad_request');
    expect(calls).toHaveLength(0);
  });

  test('the reason is cleaned, and a closure sends null times and no last date', async () => {
    const calls = standIn(() => json(HOURS));
    const body = {
      ...newChange,
      type: 'closed',
      endsOn: null,
      startTime: null,
      endTime: null,
      reason: ' \u200BNew\n Year ',
    };
    expect((await write(ADD, body)).status).toBe(201);
    expect(JSON.parse(String(calls[0].init.body))).toStrictEqual({
      ...ADD.parameters,
      p_type: 'closed',
      p_ends_on: null,
      p_start_time: null,
      p_end_time: null,
      p_reason: 'New Year',
    });
  });

  test('a past first date is left to the database', async () => {
    const calls = standIn(() => json(HOURS));
    await write(ADD, { ...ADD.body, startsOn: '2026-01-01' });
    expect(calls).toHaveLength(1);
  });

  test.each<[string, object]>([
    ['past_date', { startsOn: 'Choose today or a later date.' }],
    ['first_too_far', { startsOn: 'Choose a date within the next two years.' }],
    ['last_too_far', { endsOn: 'Choose a date within the next two years.' }],
  ])('the database’s %s marks its field', async (details, fields) => {
    standIn(() => dbError(422, details));
    const error = await expectError(await write(ADD), 422, 'invalid', { fields });
    expectLog(ADD.pattern, 422, 'invalid', error.reference);
  });
});
