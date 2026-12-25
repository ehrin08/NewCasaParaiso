import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ApiError, ErrorCode } from '../../shared/api.ts';
import app from '../../worker/index.ts';
import { ENV, get, json, standIn, TOKEN } from './stand-in.ts';

let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const MESSAGES: Record<ErrorCode, string> = {
  unauthenticated: 'Please sign in.',
  forbidden: 'You do not have access to this page.',
  account_inactive: 'This account is inactive. Please contact an administrator.',
  email_unverified: 'Please confirm your email first.',
  no_profile: 'You do not have access to this page.',
  not_found: 'We could not find that page.',
  rate_limited: 'Too many requests were sent.',
  internal: 'We could not complete that request.',
  unavailable: 'This service is not available right now.',
  bad_request: 'We could not read that request.',
  invalid: 'Check the marked fields.',
  name_taken: 'This name is already used.',
  stale: 'Someone else changed this item. Reload it and check before saving again.',
  length_missing: 'Set the length before switching this on.',
  addon_in_use: 'This add-on is included in a package.',
  addon_unavailable: 'An included add-on is not available.',
  out_of_date: 'This change is no longer as shown. Reload and check.',
  hours_overlap: 'Special hours are already set on some of these dates. End or remove those first.',
  already_added: 'This change was already added, before you edited it.',
};

/** The whole answer must be the contract shape and nothing else. */
async function expectError(response: Response, status: number, code: ErrorCode) {
  expect(response.status).toBe(status);
  const body = (await response.json()) as ApiError;
  expect(body).toEqual({
    error: {
      code,
      message: MESSAGES[code],
      reference: expect.stringMatching(/^[A-HJ-NP-Z2-9]{8}$/),
    },
  });
  expect(response.headers.get('X-Reference-Code')).toBe(body.error.reference);
  return body.error.reference;
}

const SECRET_TEXT = 'relation app.profiles does not exist at db.example-ref.supabase.co';
const dbError = (status: number, details?: string, code = `PT${status}`) =>
  json({ code, details: details ?? null, message: SECRET_TEXT, hint: SECRET_TEXT }, status);

const ROUTES = ['/api/me', '/api/home/admin'];

describe.each(ROUTES)('%s status mapping', (path) => {
  test.each<[string, () => Response, number, ErrorCode]>([
    ['database 401', () => dbError(401, 'unauthenticated'), 401, 'unauthenticated'],
    ['bad token (PostgREST)', () => dbError(401, undefined, 'PGRST301'), 401, 'unauthenticated'],
    ['403 forbidden', () => dbError(403, 'forbidden'), 403, 'forbidden'],
    ['403 inactive', () => dbError(403, 'account_inactive'), 403, 'account_inactive'],
    ['403 unverified', () => dbError(403, 'email_unverified'), 403, 'email_unverified'],
    ['403 no profile', () => dbError(403, 'no_profile'), 403, 'no_profile'],
    ['403 unknown reason', () => dbError(403, 'something_new'), 403, 'forbidden'],
    ['403 reason not from PT403', () => dbError(403, 'no_profile', '42501'), 403, 'forbidden'],
    ['403 not JSON', () => new Response('<h1>blocked</h1>', { status: 403 }), 403, 'forbidden'],
    ['429', () => dbError(429), 429, 'rate_limited'],
    ['429 not JSON', () => new Response('slow down', { status: 429 }), 429, 'rate_limited'],
    ['500 from the database', () => dbError(500, undefined, 'XX000'), 500, 'internal'],
    ['500 from the gateway', () => new Response('oops', { status: 500 }), 503, 'unavailable'],
    ['502', () => new Response('bad gateway', { status: 502 }), 503, 'unavailable'],
    ['503', () => dbError(503, undefined, 'PGRST002'), 503, 'unavailable'],
    ['504', () => new Response('', { status: 504 }), 503, 'unavailable'],
    ['521', () => new Response('', { status: 521 }), 503, 'unavailable'],
    ['400', () => dbError(400, 'forbidden', 'P0001'), 500, 'internal'],
    ['function missing (404)', () => dbError(404, undefined, 'PGRST202'), 500, 'internal'],
    ['409', () => dbError(409, undefined, '23505'), 500, 'internal'],
    ['redirect', () => new Response(null, { status: 302, headers: { Location: 'https://x.test' } }), 500, 'internal'],
    ['200 not JSON', () => new Response('<html></html>'), 500, 'internal'],
    ['200 empty', () => new Response(''), 500, 'internal'],
    ['200 null', () => json(null), 500, 'internal'],
    ['200 array', () => json([]), 500, 'internal'],
    ['200 wrong types', () => json({ home: 'admin', name: 5, role: 'admin' }), 500, 'internal'],
    ['200 unknown role', () => json({ home: 'admin', name: 'A', role: 'root' }), 500, 'internal'],
    ['200 prototype word as role', () => json({ home: 'admin', name: 'A', role: 'toString' }), 500, 'internal'],
  ])('%s', async (_name, answer, status, code) => {
    standIn(answer);
    const response = await get(path);
    const text = await response.clone().text();
    await expectError(response, status, code);
    expect(text).not.toContain('example-ref');
    expect(text).not.toContain('app.profiles');
  });
});

test('a 200 for a different home than the one asked for is refused', async () => {
  standIn(() => json({ home: 'reception', name: 'A', role: 'receptionist' }));
  await expectError(await get('/api/home/admin'), 500, 'internal');
});

test('the database’s not-found for a home is a 404', async () => {
  standIn(() => dbError(404, 'not_found'));
  await expectError(await get('/api/home/nonsense'), 404, 'not_found');
});

test('a not-found from the database is not expected on /api/me', async () => {
  standIn(() => dbError(404, 'not_found'));
  await expectError(await get('/api/me'), 500, 'internal');
});

describe('missing or unusable tokens never reach Supabase', () => {
  test.each<[string, string | undefined]>([
    ['no header', undefined],
    ['empty', ''],
    ['Bearer alone', 'Bearer '],
    ['another scheme', 'Basic abc'],
    ['two words', 'Bearer abc def'],
    ['characters no token has', 'Bearer abc"<>'],
    ['non-ASCII', 'Bearer caf\u00e9'],
  ])('%s', async (_name, authorization) => {
    const calls = standIn(() => json({ name: 'A', role: 'admin' }));
    for (const path of ROUTES) {
      const headers: Record<string, string> =
        authorization === undefined ? {} : { Authorization: authorization };
      await expectError(await app.request(path, { headers }, ENV), 401, 'unauthenticated');
    }
    expect(calls).toHaveLength(0);
  });

  test('the word Bearer is accepted in any case', async () => {
    standIn(() => json({ name: 'A', role: 'admin' }));
    const response = await app.request('/api/me', { headers: { Authorization: `bearer ${TOKEN}` } }, ENV);
    expect(response.status).toBe(200);
  });
});

describe('/api/health is 503 for every result but true', () => {
  test.each<[string, () => Response | Promise<Response>]>([
    ['false', () => json(false)],
    ['"true" as text', () => json('true')],
    ['not JSON', () => new Response('ok')],
    ['401', () => dbError(401)],
    ['403', () => dbError(403, 'forbidden')],
    ['404', () => dbError(404, undefined, 'PGRST202')],
    ['429', () => dbError(429)],
    ['500', () => dbError(500, undefined, 'XX000')],
    ['wrong address', () => Promise.reject(new TypeError(SECRET_TEXT))],
  ])('%s', async (_name, answer) => {
    standIn(answer);
    await expectError(await get('/api/health', null), 503, 'unavailable');
  });
});

test.each(ROUTES)('%s answers 503 when there is no connection', async (path) => {
  standIn(() => Promise.reject(new TypeError(SECRET_TEXT)));
  await expectError(await get(path), 503, 'unavailable');
});

describe('the 5 second limit', () => {
  // As the real fetch does, both of these fail when the signal aborts.
  const neverAnswers = (signal: AbortSignal) =>
    new Promise<Response>((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
  const neverFinishes = (signal: AbortSignal) =>
    new Response(
      new ReadableStream({
        start(controller) {
          signal.addEventListener('abort', () =>
            controller.error(new DOMException('aborted', 'AbortError')),
          );
        },
      }),
    );

  test.each([
    ['/api/health', 'no answer', neverAnswers],
    ['/api/me', 'no answer', neverAnswers],
    ['/api/home/admin', 'no answer', neverAnswers],
    ['/api/me', 'a body that never ends', neverFinishes],
  ])('%s with %s is 503 after 5 seconds, not before', async (path, _name, answer) => {
    vi.useFakeTimers();
    standIn((call) => answer(call.init.signal as AbortSignal));
    let response: Response | undefined;
    const pending = Promise.resolve(get(path)).then((value) => {
      response = value;
    });

    await vi.advanceTimersByTimeAsync(4999);
    expect(response).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    await expectError(response!, 503, 'unavailable');
  });
});

describe('missing or malformed settings', () => {
  const key = ENV.SUPABASE_PUBLISHABLE_KEY;
  const url = ENV.SUPABASE_URL;

  test.each<[string, object]>([
    ['nothing set', {}],
    ['no address', { SUPABASE_PUBLISHABLE_KEY: key }],
    ['no key', { SUPABASE_URL: url }],
    ['not an address', { SUPABASE_URL: 'casa', SUPABASE_PUBLISHABLE_KEY: key }],
    ['http', { SUPABASE_URL: 'http://example-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY: key }],
    ['with a path', { SUPABASE_URL: `${url}/rest`, SUPABASE_PUBLISHABLE_KEY: key }],
    ['with a password', { SUPABASE_URL: 'https://u:p@example-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY: key }],
    ['key with a line break', { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: 'a\nb' }],
    ['a secret key', { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_made-up' }],
  ])('%s', async (_name, env) => {
    const calls = standIn(() => json(true));
    await expectError(await get('/api/health', null, env), 503, 'unavailable');
    await expectError(await get('/api/me', TOKEN, env), 500, 'internal');
    await expectError(await get('/api/home/admin', TOKEN, env), 500, 'internal');
    expect(calls).toHaveLength(0);
  });

  test('a trailing slash on the address is fine', async () => {
    const calls = standIn(() => json(true));
    const response = await get('/api/health', null, { ...ENV, SUPABASE_URL: `${url}/` });
    expect(response.status).toBe(200);
    expect(calls[0].url).toBe(`${url}/rest/v1/rpc/health`);
  });
});

test('a fault inside the Worker is a 500 with no details', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(json({ name: 'A', role: 'admin' })));
  const env = {
    get SUPABASE_URL(): string {
      throw new Error(SECRET_TEXT);
    },
  };
  await expectError(await get('/api/me', TOKEN, env), 500, 'internal');
  expect(JSON.stringify(log.mock.calls)).not.toContain('app.profiles');
});

test.each([
  ['GET', '/api'],
  ['GET', '/api/'],
  ['GET', '/api/me/'],
  ['GET', '/api/home'],
  ['GET', '/api/home/admin/more'],
  ['POST', '/api/me'],
  ['DELETE', '/api/home/admin'],
  ['OPTIONS', '/api/health'],
])('%s %s is a 404 and asks Supabase nothing', async (method, path) => {
  const calls = standIn(() => json(true));
  const response = await app.request(path, { method }, ENV);
  await expectError(response, 404, 'not_found');
  expect(calls).toHaveLength(0);
});

describe('the log', () => {
  const only = () => {
    expect(log).toHaveBeenCalledTimes(1);
    return JSON.parse(String(log.mock.calls[0][0])) as Record<string, unknown>;
  };

  test('holds reference, time, route, status and code, and nothing else', async () => {
    standIn(() => json({ code: 'PT403', details: 'forbidden', message: 'ana@example.com' }, 403));
    const response = await get('/api/home/ana@example.com?name=Ana&token=abc');
    const reference = await expectError(response, 403, 'forbidden');

    expect(only()).toEqual({
      reference,
      time: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
      route: '/api/home/:home',
      status: 403,
      code: 'forbidden',
    });
    expect(String(log.mock.calls[0][0])).not.toMatch(/ana|made\.up\.token|abc/i);
  });

  test('never holds an unknown address', async () => {
    const response = await app.request('/api/ana@example.com?q=secret', {}, ENV);
    await expectError(response, 404, 'not_found');
    expect(only().route).toBe('unknown');
    expect(String(log.mock.calls[0][0])).not.toMatch(/ana|secret/);
  });
});
