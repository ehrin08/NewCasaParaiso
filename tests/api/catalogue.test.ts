// The catalogue requests: design 0004, section 6.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type {
  ApiError,
  Catalogue,
  CatalogueAddon,
  CatalogueService,
  ErrorCode,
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

const SERVICE: CatalogueService = {
  id: 7,
  version: 3,
  slug: 'made-up',
  name: 'Made Up',
  category: 'massage',
  description: 'One\nTwo',
  priceCentavos: 64950,
  priceIsFrom: false,
  durationMinutes: 60,
  earnsCommission: true,
  includesVipRoom: false,
  isActive: false,
  includedAddonIds: [1, 2],
};
const ADDON: CatalogueAddon = {
  id: 4,
  version: 1,
  code: 'made-up-extra',
  name: 'Made Up Extra',
  category: 'massage',
  description: null,
  priceCentavos: 20000,
  durationMinutes: null,
  isActive: false,
};
const CATALOGUE: Catalogue = { services: [SERVICE], addons: [ADDON] };

const serviceFields = {
  name: 'Made Up',
  description: 'One\nTwo',
  priceCentavos: 64950,
  priceIsFrom: false,
  durationMinutes: 60,
  includesVipRoom: false,
  includedAddonIds: [1, 2],
};
const addonFields = {
  name: 'Made Up Extra',
  description: null,
  priceCentavos: 20000,
  durationMinutes: null,
};

const serviceParameters = {
  p_name: 'Made Up',
  p_description: 'One\nTwo',
  p_price_centavos: 64950,
  p_price_is_from: false,
  p_duration_minutes: 60,
  p_includes_vip_room: false,
  p_included_addon_ids: [1, 2],
};
const addonParameters = {
  p_name: 'Made Up Extra',
  p_description: null,
  p_price_centavos: 20000,
  p_duration_minutes: null,
};

interface Write {
  method: string;
  path: string;
  pattern: string;
  body: Record<string, unknown>;
  rpc: string;
  parameters: Record<string, unknown>;
  saved: object;
  status: number;
}

const WRITES: Write[] = [
  {
    method: 'POST',
    path: '/api/admin/services',
    pattern: '/api/admin/services',
    body: { ...serviceFields, category: 'massage' },
    rpc: 'save_service',
    parameters: { p_id: null, p_version: null, p_category: 'massage', ...serviceParameters },
    saved: SERVICE,
    status: 201,
  },
  {
    method: 'PUT',
    path: '/api/admin/services/7',
    pattern: '/api/admin/services/:id',
    body: { ...serviceFields, version: 3 },
    rpc: 'save_service',
    parameters: { p_id: 7, p_version: 3, p_category: null, ...serviceParameters },
    saved: SERVICE,
    status: 200,
  },
  {
    method: 'PUT',
    path: '/api/admin/services/7/active',
    pattern: '/api/admin/services/:id/active',
    body: { version: 3, isActive: true },
    rpc: 'set_service_active',
    parameters: { p_id: 7, p_version: 3, p_is_active: true },
    saved: SERVICE,
    status: 200,
  },
  {
    method: 'POST',
    path: '/api/admin/addons',
    pattern: '/api/admin/addons',
    body: { ...addonFields, category: 'massage' },
    rpc: 'save_addon',
    parameters: { p_id: null, p_version: null, p_category: 'massage', ...addonParameters },
    saved: ADDON,
    status: 201,
  },
  {
    method: 'PUT',
    path: '/api/admin/addons/4',
    pattern: '/api/admin/addons/:id',
    body: { ...addonFields, version: 1 },
    rpc: 'save_addon',
    parameters: { p_id: 4, p_version: 1, p_category: null, ...addonParameters },
    saved: ADDON,
    status: 200,
  },
  {
    method: 'PUT',
    path: '/api/admin/addons/4/active',
    pattern: '/api/admin/addons/:id/active',
    body: { version: 1, isActive: false },
    rpc: 'set_addon_active',
    parameters: { p_id: 4, p_version: 1, p_is_active: false },
    saved: ADDON,
    status: 200,
  },
];

const [ADD_SERVICE, CHANGE_SERVICE, SERVICE_ACTIVE, ADD_ADDON, CHANGE_ADDON, ADDON_ACTIVE] = WRITES;
const TABLE = WRITES.map((write) => [`${write.method} ${write.pattern}`, write] as const);

const write = (w: Write, body: unknown = w.body, options?: Parameters<typeof send>[3]) =>
  send(w.method, w.path, body, options);

const SECRET_TEXT = 'relation app.services does not exist at db.example-ref.supabase.co';

const dbError = (status: number, details?: string, code = `PT${status}`, hint = SECRET_TEXT) =>
  json({ code, details: details ?? null, message: SECRET_TEXT, hint }, status);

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
  expect(text).not.toContain('app.services');
  return body.error;
}

test('every writing route of the Worker is tested here and has its pattern in ROUTES', () => {
  const writing = app.routes
    .filter((route) => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(route.method))
    // The opening hours routes are gone through in hours.test.ts.
    .filter((route) => !route.path.startsWith('/api/admin/hours'))
    .map((route) => `${route.method} ${route.path}`);
  expect([...new Set(writing)].sort()).toEqual(TABLE.map(([name]) => name).sort());
  for (const w of WRITES) expect(Object.values<string>(ROUTES)).toContain(w.pattern);
});

describe('GET /api/admin/catalogue', () => {
  test('returns the catalogue, asked for with the person’s own token', async () => {
    const calls = standIn(() =>
      json({
        services: [{ ...SERVICE, extra: 'no' }],
        addons: [{ ...ADDON, extra: 'no' }],
        extra: 'no',
      }),
    );
    const response = await get('/api/admin/catalogue');

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(CATALOGUE);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${SUPABASE_URL}/rest/v1/rpc/get_admin_catalogue`);
    expect(JSON.parse(String(calls[0].init.body))).toStrictEqual({});
    expect(calls[0].headers.get('apikey')).toBe(PUBLISHABLE_KEY);
    expect(calls[0].headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].headers.get('Content-Profile')).toBe('api');
  });

  test('without a token is 401 and asks nothing (C-11)', async () => {
    const calls = standIn(() => json(CATALOGUE));
    await expectError(await get('/api/admin/catalogue', null), 401, 'unauthenticated');
    expect(calls).toHaveLength(0);
  });

  test.each<[number, string, ErrorCode]>([
    [401, 'unauthenticated', 'unauthenticated'],
    [403, 'forbidden', 'forbidden'],
    [403, 'account_inactive', 'account_inactive'],
    [403, 'email_unverified', 'email_unverified'],
    [403, 'no_profile', 'no_profile'],
  ])('relays a %s %s and no catalogue data (C-8 to C-12)', async (status, details, code) => {
    standIn(() => dbError(status, details));
    await expectError(await get('/api/admin/catalogue'), status, code);
  });

  test('a not-found is not expected here', async () => {
    standIn(() => dbError(404, 'not_found'));
    await expectError(await get('/api/admin/catalogue'), 500, 'internal');
  });

  test.each<[string, unknown]>([
    ['null', null],
    ['a list', []],
    ['no add-ons', { services: [] }],
    ['services not a list', { services: {}, addons: [] }],
    ['a null service', { services: [null], addons: [] }],
    ['a price as text', { services: [{ ...SERVICE, priceCentavos: '649.50' }], addons: [] }],
    ['a price with a fraction', { services: [], addons: [{ ...ADDON, priceCentavos: 1.5 }] }],
    ['an unknown category', { services: [], addons: [{ ...ADDON, category: 'hair' }] }],
    ['no version', { services: [{ ...SERVICE, version: undefined }], addons: [] }],
    ['a missing list of ids', { services: [{ ...SERVICE, includedAddonIds: null }], addons: [] }],
    ['database names', { services: [{ ...SERVICE, isActive: undefined, is_active: true }], addons: [] }],
  ])('an answer with %s is 500', async (_name, data) => {
    standIn(() => json(data));
    await expectError(await get('/api/admin/catalogue'), 500, 'internal');
  });
});

describe.each(TABLE)('%s', (_name, w) => {
  test('sends the database each parameter and returns the saved item (C-7)', async () => {
    const calls = standIn(() => json({ ...w.saved, extra: 'no' }));
    const response = await write(w);

    expect(response.status).toBe(w.status);
    expect(await response.json()).toStrictEqual(w.saved);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${SUPABASE_URL}/rest/v1/rpc/${w.rpc}`);
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init.body))).toStrictEqual(w.parameters);
    expect(calls[0].headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].headers.get('apikey')).toBe(PUBLISHABLE_KEY);
    expect(calls[0].headers.get('Content-Profile')).toBe('api');
    expect(log).not.toHaveBeenCalled();
  });

  test('accepts a charset on the content type', async () => {
    standIn(() => json(w.saved));
    const response = await write(w, w.body, { type: 'Application/JSON; charset=UTF-8' });
    expect(response.status).toBe(w.status);
  });

  test('refuses a missing token before reading anything (C-11)', async () => {
    const calls = standIn(() => json(w.saved));
    await expectError(await write(w, 'not json', { token: '', type: 'text/plain' }), 401, 'unauthenticated');
    expect(calls).toHaveLength(0);
  });

  test.each(['', 'text/plain', 'application/x-www-form-urlencoded', 'application/jsonx', 'text/json'])(
    'refuses the content type "%s"',
    async (type) => {
      const calls = standIn(() => json(w.saved));
      // Bytes, so that no content type is added for us.
      const bytes = new TextEncoder().encode(JSON.stringify(w.body));
      await expectError(await write(w, bytes, { type }), 400, 'bad_request');
      expect(calls).toHaveLength(0);
    },
  );

  test('takes 16 KB and refuses one byte more, with or without a given length', async () => {
    const calls = standIn(() => json(w.saved));
    const text = JSON.stringify(w.body);
    const sized = (bytes: number) => text + ' '.repeat(bytes - new TextEncoder().encode(text).length);

    expect((await write(w, sized(16 * 1024))).status).toBe(w.status);
    await expectError(await write(w, sized(16 * 1024 + 1)), 400, 'bad_request');
    const headers = { 'Content-Length': String(16 * 1024 + 1) };
    await expectError(await write(w, sized(16 * 1024 + 1), { headers }), 400, 'bad_request');
    expect(calls).toHaveLength(1);
  });

  test.each<[string, string | undefined]>([
    ['no body', undefined],
    ['an empty body', ''],
    ['broken JSON', '{"version":'],
    ['a list', '[]'],
    ['a list holding the body', JSON.stringify([w.body])],
    ['null', 'null'],
    ['a number', '5'],
    ['text', '"name"'],
  ])('refuses %s', async (_what, body) => {
    const calls = standIn(() => json(w.saved));
    // Sent directly: `write` would replace a missing body with the good one.
    await expectError(await send(w.method, w.path, body), 400, 'bad_request');
    expect(calls).toHaveLength(0);
  });

  // Written as text, so that "__proto__" is a real key.
  test.each(['__proto__', 'constructor', 'toString', 'id', 'slug', 'code', 'earnsCommission', 'p_id'])(
    'refuses the unknown key %s (C-23, C-26)',
    async (key) => {
      const calls = standIn(() => json(w.saved));
      const body = `{"${key}":1,${JSON.stringify(w.body).slice(1)}`;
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
  ])('relays a %s %s from the database (C-8 to C-12)', async (status, details, code) => {
    standIn(() => dbError(status, details));
    await expectError(await write(w), status, code);
  });

  test('a lost connection is 503, and the save is not repeated', async () => {
    const calls = standIn(() => Promise.reject(new TypeError(SECRET_TEXT)));
    await expectError(await write(w), 503, 'unavailable');
    expect(calls).toHaveLength(1);
  });

  test('a busy catalogue lock is 503', async () => {
    standIn(() => dbError(500, undefined, '55P03'));
    await expectError(await write(w), 503, 'unavailable');
  });

  test('an answer that is not the saved item is 500', async () => {
    for (const data of [null, [], {}, true]) {
      standIn(() => json(data));
      await expectError(await write(w), 500, 'internal');
    }
  });

  test('logs the route pattern and never the body', async () => {
    standIn(() => dbError(409, 'name_taken'));
    const error = await expectError(await write(w), 409, 'name_taken');
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toEqual({
      reference: error.reference,
      time: expect.any(String),
      route: w.pattern,
      status: 409,
      code: 'name_taken',
    });
  });

  test('gives no CORS header, on the request or on OPTIONS', async () => {
    standIn(() => json(w.saved));
    const origin = { headers: { Origin: 'https://elsewhere.test' } };
    const answered = await write(w, w.body, origin);
    const preflight = await app.request(w.path, {
      method: 'OPTIONS',
      headers: { Origin: 'https://elsewhere.test', 'Access-Control-Request-Method': w.method },
    });
    expect(preflight.status).toBe(404);
    for (const response of [answered, preflight]) {
      const cors = [...response.headers.keys()].filter((name) => name.startsWith('access-control-'));
      expect(cors).toEqual([]);
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    }
  });
});

const WITH_ID = WRITES.filter((w) => w.pattern.includes(':id'));

describe.each(WITH_ID.map((w) => [w.pattern, w] as const))('%s', (_name, w) => {
  test.each(['0', '-1', '1.5', '01', 'abc', '1e3', '0x10', '9007199254740992', '%20'])(
    'the id %s is 404 and asks nothing',
    async (id) => {
      const calls = standIn(() => json(w.saved));
      const response = await send(w.method, w.pattern.replace(':id', id), w.body);
      await expectError(response, 404, 'not_found');
      expect(calls).toHaveLength(0);
    },
  );

  test('the largest safe id is passed on', async () => {
    const calls = standIn(() => json(w.saved));
    await send(w.method, w.pattern.replace(':id', String(Number.MAX_SAFE_INTEGER)), w.body);
    expect(JSON.parse(String(calls[0].init.body)).p_id).toBe(Number.MAX_SAFE_INTEGER);
  });

  test('the database’s not-found is a 404', async () => {
    standIn(() => dbError(404, 'not_found'));
    await expectError(await write(w), 404, 'not_found');
  });

  test.each([undefined, 0, 1.5, 2147483648, -1, '1', null])(
    'the version %s is a broken request (C-28)',
    async (version) => {
      const calls = standIn(() => json(w.saved));
      await expectError(await write(w, { ...w.body, version }), 400, 'bad_request');
      expect(calls).toHaveLength(0);
    },
  );

  test('the version 2147483647 is passed on', async () => {
    const calls = standIn(() => json(w.saved));
    expect((await write(w, { ...w.body, version: 2147483647 })).status).toBe(200);
    expect(JSON.parse(String(calls[0].init.body)).p_version).toBe(2147483647);
  });

  test('a category cannot be changed (C-23)', async () => {
    const calls = standIn(() => json(w.saved));
    await expectError(await write(w, { ...w.body, category: 'nails' }), 400, 'bad_request');
    expect(calls).toHaveLength(0);
  });
});

test.each([SERVICE_ACTIVE, ADDON_ACTIVE])('$pattern wants a real boolean', async (w) => {
  const calls = standIn(() => json(w.saved));
  for (const isActive of [undefined, null, 0, 1, 'true']) {
    await expectError(await write(w, { version: 1, isActive }), 400, 'bad_request');
  }
  expect(calls).toHaveLength(0);
});

test('a POST takes no version', async () => {
  const calls = standIn(() => json(SERVICE));
  await expectError(await write(ADD_SERVICE, { ...ADD_SERVICE.body, version: 1 }), 400, 'bad_request');
  await expectError(await write(ADD_ADDON, { ...ADD_ADDON.body, version: 1 }), 400, 'bad_request');
  expect(calls).toHaveLength(0);
});

test('an add-on takes none of the service keys', async () => {
  const calls = standIn(() => json(ADDON));
  for (const key of ['priceIsFrom', 'includesVipRoom', 'includedAddonIds', 'isActive']) {
    await expectError(await write(CHANGE_ADDON, { ...CHANGE_ADDON.body, [key]: false }), 400, 'bad_request');
  }
  expect(calls).toHaveLength(0);
});

describe('field rules (C-15 to C-19, C-24, C-27)', () => {
  const service = [ADD_SERVICE, CHANGE_SERVICE];
  const addon = [ADD_ADDON, CHANGE_ADDON];
  const both = [...service, ...addon];

  test.each<[string, Write[], object, object]>([
    ['a spaces-only name', both, { name: '  ' }, { name: 'Enter a name.' }],
    ['a name of 256', both, { name: 'a'.repeat(256) }, { name: 'Use 255 characters or fewer.' }],
    ['a description of 2,001', both, { description: 'a'.repeat(2001) }, { description: 'Use 2,000 characters or fewer.' }],
    ['no price', both, { priceCentavos: undefined }, { priceCentavos: 'Enter a price.' }],
    ['a negative price', both, { priceCentavos: -1 }, { priceCentavos: 'The price cannot be below ₱0.00.' }],
    ['a price with three decimals', both, { priceCentavos: 64950.5 }, { priceCentavos: 'Use no more than two decimal places.' }],
    ['a price over the limit', both, { priceCentavos: 10_000_000_000 }, { priceCentavos: 'Use ₱99,999,999.99 or less.' }],
    ['a length of 14', service, { durationMinutes: 14 }, { durationMinutes: 'Enter 15 to 480 minutes.' }],
    ['a length of 481', service, { durationMinutes: 481 }, { durationMinutes: 'Enter 15 to 480 minutes.' }],
    ['a length of 60.5', service, { durationMinutes: 60.5 }, { durationMinutes: 'Enter whole minutes, such as 45.' }],
    ['extra minutes of -1', addon, { durationMinutes: -1 }, { durationMinutes: 'Enter 0 to 480 minutes.' }],
    ['extra minutes of 481', addon, { durationMinutes: 481 }, { durationMinutes: 'Enter 0 to 480 minutes.' }],
    ['extra minutes of 0.5', addon, { durationMinutes: 0.5 }, { durationMinutes: 'Enter whole minutes, such as 30.' }],
    ['the same add-on twice', service, { includedAddonIds: [2, 2] }, { includedAddonIds: 'Check the included add-ons.' }],
    ['an add-on id that is not safe', service, { includedAddonIds: [2 ** 53] }, { includedAddonIds: 'Check the included add-ons.' }],
    ['no add-on list', service, { includedAddonIds: undefined }, { includedAddonIds: 'Check the included add-ons.' }],
    ['a nail service with the VIP Room', [ADD_SERVICE], { category: 'nails', includesVipRoom: true, includedAddonIds: [] }, { includesVipRoom: 'Only massage services can include the VIP Room.' }],
    ['a nail service with add-ons', [ADD_SERVICE], { category: 'nails' }, { includedAddonIds: 'Nail services cannot include add-ons.' }],
    ['a massage "from" price', [ADD_SERVICE], { priceIsFrom: true }, { priceIsFrom: 'Only nail services can have a "from" price.' }],
    ['no category', [ADD_SERVICE, ADD_ADDON], { category: undefined }, { category: 'Choose a category.' }],
  ])('%s is 422', async (_name, writes, change, fields) => {
    const calls = standIn(() => json(SERVICE));
    for (const w of writes) {
      await expectError(await write(w, { ...w.body, ...change }), 422, 'invalid', { fields });
    }
    expect(calls).toHaveLength(0);
  });

  test.each<[string, Write, object, Record<string, unknown>]>([
    ['a name of 255', ADD_SERVICE, { name: 'a'.repeat(255) }, { p_name: 'a'.repeat(255) }],
    ['a description of 2,000', ADD_ADDON, { description: 'a'.repeat(2000) }, { p_description: 'a'.repeat(2000) }],
    ['an empty description', ADD_SERVICE, { description: '' }, { p_description: null }],
    ['text to clean', CHANGE_ADDON, { name: ' \u200BMade\t\tUp ', description: 'a\r\nb ' }, { p_name: 'Made Up', p_description: 'a\nb' }],
    ['₱0.00', ADD_ADDON, { priceCentavos: 0 }, { p_price_centavos: 0 }],
    ['the top price', CHANGE_SERVICE, { priceCentavos: 9_999_999_999 }, { p_price_centavos: 9_999_999_999 }],
    ['a length of 15', ADD_SERVICE, { durationMinutes: 15 }, { p_duration_minutes: 15 }],
    ['a length of 480', CHANGE_SERVICE, { durationMinutes: 480 }, { p_duration_minutes: 480 }],
    ['no length (C-20)', ADD_SERVICE, { durationMinutes: null }, { p_duration_minutes: null }],
    ['extra minutes of 0', ADD_ADDON, { durationMinutes: 0 }, { p_duration_minutes: 0 }],
    ['extra minutes of 480', CHANGE_ADDON, { durationMinutes: 480 }, { p_duration_minutes: 480 }],
  ])('%s is passed on', async (_name, w, change, parameters) => {
    const calls = standIn(() => json(w.saved));
    expect((await write(w, { ...w.body, ...change })).status).toBe(w.status);
    expect(JSON.parse(String(calls[0].init.body))).toStrictEqual({ ...w.parameters, ...parameters });
  });

  test('a broken version is answered before wrong fields', async () => {
    standIn(() => json(SERVICE));
    const body = { ...CHANGE_SERVICE.body, version: 0, name: '' };
    await expectError(await write(CHANGE_SERVICE, body), 400, 'bad_request');
  });
});

describe('refusals from the database (C-20, C-21, C-24, C-25, C-28)', () => {
  test.each(['name_taken', 'stale', 'length_missing'] as const)(
    '%s is a 409 without the database’s text',
    async (reason) => {
      standIn(() => dbError(409, reason));
      for (const w of WRITES) await expectError(await write(w), 409, reason);
    },
  );

  test.each<[string, Write, string[]]>([
    ['addon_in_use', ADDON_ACTIVE, ['AURORA', 'HESTIA']],
    ['addon_in_use', CHANGE_ADDON, ['Made "Up", with a comma']],
    ['addon_unavailable', CHANGE_SERVICE, ['Ventosa']],
    ['addon_unavailable', SERVICE_ACTIVE, []],
  ])('%s carries the names from the hint', async (reason, w, names) => {
    standIn(() => dbError(409, reason, 'PT409', JSON.stringify(names)));
    await expectError(await write(w), 409, reason as ErrorCode, { names });
  });

  test.each(['not json', '"Ventosa"', '{"names":[]}', '[1]', '[null]', ''])(
    'names that are not a list of texts (%s) are a 500',
    async (hint) => {
      for (const reason of ['addon_in_use', 'addon_unavailable']) {
        standIn(() => dbError(409, reason, 'PT409', hint));
        await expectError(await write(ADDON_ACTIVE), 500, 'internal');
      }
    },
  );

  test.each<[string, () => Response]>([
    ['an unknown reason', () => dbError(409, 'something_new')],
    ['a prototype word', () => dbError(409, 'toString')],
    ['no reason', () => dbError(409)],
    ['a reason not from PT409', () => dbError(409, 'stale', '23505')],
    ['a unique constraint', () => dbError(409, 'Key (name) already exists.', '23505')],
    ['a check constraint', () => dbError(400, undefined, '23514')],
    ['a wrong call', () => dbError(400, undefined, '22023')],
    ['a missing function', () => dbError(404, undefined, 'PGRST202')],
    ['another database fault', () => dbError(500, undefined, 'XX000')],
  ])('%s is a 500', async (_name, answer) => {
    standIn(answer);
    await expectError(await write(CHANGE_SERVICE), 500, 'internal');
  });
});

test('an error with no extra is written exactly as before', async () => {
  const response = await get('/api/admin/catalogue', null);
  const reference = response.headers.get('X-Reference-Code');
  expect(await response.text()).toBe(
    `{"error":{"code":"unauthenticated","message":"Please sign in.","reference":"${reference}"}}`,
  );
});
