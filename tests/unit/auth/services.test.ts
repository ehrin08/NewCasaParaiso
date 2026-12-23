// The real supabase-js library against a stand-in for the network. Nothing is contacted.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { readConfig } from '../../../src/auth/config.ts';
import { createAuthServices } from '../../../src/auth/services.ts';
import { Clock, fail, MINUTE, SharedStorage } from './fakes.ts';

const env = {
  VITE_SUPABASE_URL: 'https://example.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
};

describe('configuration', () => {
  test.each(['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'] as const)(
    'a missing %s is named, and no value is shown',
    (name) => {
      const broken = { ...env, [name]: ' ' };
      expect(() => readConfig(broken)).toThrow(name);
      try {
        readConfig(broken);
      } catch (error) {
        expect(String(error)).not.toMatch(/example|test-publishable-key/);
      }
    },
  );

  test('the site key is optional', () => {
    expect(readConfig(env).turnstileSiteKey).toBeNull();
    expect(readConfig({ ...env, VITE_TURNSTILE_SITE_KEY: 'key' }).turnstileSiteKey).toBe('key');
  });

  test('Google sign-in is on only when the setting is "on"', () => {
    expect(readConfig({ ...env, VITE_GOOGLE_SIGN_IN: 'on' }).googleSignIn).toBe(true);
  });

  test.each([undefined, '', 'ON', 'On', 'true', 'off', '1', ' on ', 'on\n'])('%j leaves Google sign-in off', (value) => {
    expect(readConfig({ ...env, VITE_GOOGLE_SIGN_IN: value }).googleSignIn).toBe(false);
  });
});

const base64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

function jwt(secondsLeft: number) {
  const exp = Math.floor(Date.now() / 1000) + secondsLeft;
  return `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: 'u1', exp })}.c2ln`;
}

const user = { id: 'u1', email: 'ana@example.com', identities: [] };

function sessionBody(secondsLeft = 900) {
  return {
    access_token: jwt(secondsLeft),
    refresh_token: 'refresh-1',
    token_type: 'bearer',
    expires_in: secondsLeft,
    expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
    user,
  };
}

type Route = (body: Record<string, unknown>) => Response | Promise<Response>;

function setup(
  routes: Record<string, Route>,
  shared = new SharedStorage(),
  clock = new Clock(),
  { tabStorage = new SharedStorage(), extra = {} } = {},
) {
  const requests: { path: string; body: Record<string, unknown>; apikey: string | null }[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), 'http://app.test');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    const path = url.pathname.replace('/auth/v1', '');
    requests.push({ path, body, apikey: new Headers(init?.headers).get('apikey') });
    const route = routes[path];
    if (!route) throw new TypeError(`no stand-in for ${path}`);
    return route(body);
  };
  // Storage events from the other tabs sharing this storage.
  let heard: ((key: string, value: string | null) => void) | null = null;
  const storage = shared.forTab({}, (key, value) => heard?.(key, value));
  const services = createAuthServices(
    { ...env, ...extra },
    { storage, tabStorage: tabStorage.forTab({}), fetch, now: clock.now },
  );
  heard = services.session.onStorage;
  return { services, requests, shared, tabStorage, clock, paths: () => requests.map((r) => r.path) };
}

const signInRoutes: Record<string, Route> = {
  '/token': () => Response.json(sessionBody()),
  '/api/me': () => Response.json({ name: 'Ana', role: 'customer' }),
  '/user': () => Response.json(user),
  '/logout': () => new Response(null, { status: 204 }),
};

const supabaseError = (status: number, code: string, msg = 'x') =>
  Response.json({ code: status, error_code: code, msg }, { status });

const signIn = { email: 'ana@example.com', password: 'secret-12', captchaToken: 'captcha-1' };

describe('with the real library', () => {
  test('a sign-in stores the session under casa.auth and sends the CAPTCHA token', async () => {
    const t = setup(signInRoutes);
    t.services.session.start();
    expect(await t.services.actions.signIn(signIn)).toMatchObject({ kind: 'signed_in' });
    expect(t.requests[0]!.body).toMatchObject({
      email: 'ana@example.com',
      gotrue_meta_security: { captcha_token: 'captcha-1' },
    });
    expect([...t.shared.values.keys()].sort()).toEqual(['casa.auth', 'casa.lastActivity']);
    expect(t.shared.log[0]).toBe('set casa.lastActivity');
  });

  test('the temporary client keeps nothing', async () => {
    const t = setup({ ...signInRoutes, '/api/me': () => new Response(null, { status: 503 }) });
    t.services.session.start();
    expect(await t.services.actions.signIn(signIn)).toEqual({ kind: 'unavailable' });
    expect(t.shared.values.size).toBe(0);
  });

  test.each([
    ['/signup', 'signUp'],
    ['/recover', 'forgotPassword'],
    ['/resend', 'resendVerification'],
  ] as const)('%s: a failed email send looks sent', async (path, action) => {
    const t = setup({
      [path]: () => supabaseError(500, 'unexpected_failure', 'Error sending confirmation mail'),
    });
    const input = { ...signIn, name: 'Ana', phone: '' };
    expect(await t.services.actions[action](input)).toMatchObject({ kind: 'sent' });
    expect(t.requests[0]!.body).toMatchObject({
      gotrue_meta_security: { captcha_token: 'captcha-1' },
    });
  });

  test('real error answers are read by their code', async () => {
    const t = setup({ '/token': () => supabaseError(400, 'invalid_credentials') });
    expect(await t.services.actions.signIn(signIn)).toEqual({ kind: 'wrong_details' });
  });

  test('confirm sends the typed email with the link token', async () => {
    const t = setup({
      ...signInRoutes,
      '/token': () => supabaseError(400, 'email_not_confirmed'),
      '/verify': () => supabaseError(403, 'otp_expired'),
    });
    const result = await t.services.actions.confirmEmail({ ...signIn, token: '0123456789' });
    expect(result).toEqual({ kind: 'link_invalid' });
    expect(t.requests[1]!.body).toMatchObject({
      email: 'ana@example.com',
      token: '0123456789',
      type: 'email',
    });
  });

  test('a reset that fails to save can be retried without using the link again', async () => {
    let attempts = 0;
    const t = setup({
      ...signInRoutes,
      '/verify': () => Response.json(sessionBody()),
      '/user': () =>
        ++attempts === 1 ? supabaseError(422, 'same_password') : Response.json(user),
    });
    t.services.session.start();
    const reset = t.services.actions.createPasswordReset('abc123');
    expect(await reset.save({ password: 'secret-12' })).toEqual({ kind: 'same_password' });
    expect(t.shared.values.size).toBe(0);
    expect(await reset.save({ password: 'secret-13' })).toMatchObject({ kind: 'signed_in' });
    expect(t.paths().filter((p) => p === '/verify')).toHaveLength(1);
  });

  test('sign-out removes the session', async () => {
    const t = setup(signInRoutes);
    t.services.session.start();
    await t.services.actions.signIn(signIn);
    await t.services.actions.signOut();
    expect(t.shared.values.has('casa.auth')).toBe(false);
    await expect.poll(() => t.paths()).toContain('/logout');
  });

  test('start-up after 120 idle minutes does not show a signed-in state', async () => {
    const shared = new SharedStorage();
    const clock = new Clock();
    shared.values.set('casa.auth', JSON.stringify(sessionBody(-60)));
    shared.values.set('casa.lastActivity', String(clock.now() - 121 * MINUTE));
    const t = setup(signInRoutes, shared, clock);
    t.services.session.start();
    expect(t.services.session.getState()).toMatchObject({ notice: 'inactivity' });
    // The old session is still revoked on the server, without being stored again.
    await expect.poll(() => t.paths()).toContain('/logout');
    expect(shared.values.has('casa.auth')).toBe(false);
    expect(shared.log).not.toContain('set casa.auth');
  });

  test('start-up with a session the server has ended says so', async () => {
    const shared = new SharedStorage();
    const clock = new Clock();
    shared.values.set('casa.auth', JSON.stringify(sessionBody(-60)));
    shared.values.set('casa.lastActivity', String(clock.now()));
    const t = setup(
      { '/token': () => supabaseError(400, 'refresh_token_not_found') },
      shared,
      clock,
    );
    t.services.session.start();
    await expect
      .poll(() => t.services.session.getState())
      .toMatchObject({ status: 'signed_out', notice: 'ended' });
    expect(shared.values.has('casa.auth')).toBe(false);
  });
});

const never = () => new Promise<Response>(() => {});

function held() {
  let release!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => (release = resolve));
  return { route: () => response, release };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** A browser whose stored session is as given. */
function stored(secondsLeft: number, idleMinutes = 0) {
  const shared = new SharedStorage();
  const clock = new Clock();
  shared.values.set('casa.auth', JSON.stringify(sessionBody(secondsLeft)));
  shared.values.set('casa.lastActivity', String(clock.now() - idleMinutes * MINUTE));
  return { shared, clock };
}

afterEach(() => vi.useRealTimers());

test('a 429 on refresh with an expired token keeps the session and shows 503 (finding 1)', async () => {
  vi.useFakeTimers();
  const { shared, clock } = stored(-60);
  const t = setup({ '/token': () => supabaseError(429, 'over_request_rate_limit') }, shared, clock);
  t.services.session.start();
  const result = t.services.api.getMe();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(await result).toMatchObject({ kind: 'unavailable' });
  expect(shared.values.has('casa.auth')).toBe(true);
  expect(t.services.session.getState()).toEqual({ status: 'signed_in', userId: 'u1' });
});

test('a 429 on signing in is still the limit message', async () => {
  const t = setup({ '/token': () => supabaseError(429, 'over_request_rate_limit') });
  expect(await t.services.actions.signIn(signIn)).toEqual({ kind: 'rate_limited' });
});

test('building the services sends nothing, even for an old session (finding 2)', async () => {
  const { shared, clock } = stored(-60, 121);
  const t = setup(signInRoutes, shared, clock);
  await settle();
  expect(t.paths()).toEqual([]);
  expect(shared.log).toEqual([]);
});

test('a sign-out on a stalled network is not undone by a reload (finding 3)', async () => {
  const { shared, clock } = stored(-60);
  const a = setup({ '/token': never }, shared, clock);
  void a.services.actions.signOut();
  await settle();
  const reloaded = setup({ '/token': never }, shared, clock);
  reloaded.services.session.start();
  expect(reloaded.services.session.getState()).toMatchObject({ status: 'signed_out' });
});

describe('a sign-out still under way does not touch a new sign-in (finding 4)', () => {
  async function signInElsewhere(shared: SharedStorage, clock: Clock) {
    const b = setup(signInRoutes, shared, clock);
    b.services.session.start();
    await settle();
    expect(await b.services.actions.signIn(signIn)).toMatchObject({ kind: 'signed_in' });
    return { b, session: shared.values.get('casa.auth'), time: shared.values.get('casa.lastActivity') };
  }

  test.each([
    ['the logout request fails slowly', 900, '/logout'],
    ['the old token is still being refreshed', -60, '/token'],
  ])('%s', async (_name, secondsLeft, path) => {
    const { shared, clock } = stored(secondsLeft);
    const slow = held();
    const a = setup({ ...signInRoutes, [path]: slow.route }, shared, clock);
    void a.services.actions.signOut();
    await settle();

    const other = await signInElsewhere(shared, clock);
    slow.release(
      path === '/logout' ? supabaseError(400, 'bad_request') : Response.json(sessionBody()),
    );
    await settle();

    expect(shared.values.get('casa.auth')).toBe(other.session);
    expect(shared.values.get('casa.lastActivity')).toBe(other.time);
    expect(other.b.services.session.getState()).toEqual({ status: 'signed_in', userId: 'u1' });
  });
});

test('both tabs show the inactivity notice when the token had expired (finding 5)', async () => {
  const { shared, clock } = stored(900);
  const a = setup(signInRoutes, shared, clock);
  const b = setup(signInRoutes, shared, clock);
  a.services.session.start();
  b.services.session.start();
  await settle();
  shared.values.set('casa.auth', JSON.stringify(sessionBody(-60)));
  clock.advance(121 * MINUTE);

  await a.services.session.check();
  await settle();

  const notice = { status: 'signed_out', notice: 'inactivity' };
  expect(a.services.session.getState()).toMatchObject(notice);
  expect(b.services.session.getState()).toMatchObject(notice);
});

describe('requests give up after 15 seconds', () => {
  const stalledBody = () => new Response(new ReadableStream({ start() {} }), { status: 200 });

  test.each<[string, Record<string, Route>]>([
    ['Supabase gives no answer', { '/token': never }],
    ['our API gives no answer', { ...signInRoutes, '/api/me': never }],
    ['the body never ends', { ...signInRoutes, '/api/me': stalledBody }],
  ])('%s', async (_name, routes) => {
    vi.useFakeTimers();
    const t = setup(routes);
    let result: unknown = 'waiting';
    void t.services.actions.signIn(signIn).then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(14_000);
    expect(result).toBe('waiting');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(result).toMatchObject({ kind: 'unavailable' });
  });

  test('a stalled refresh is still retried by the library and keeps the session', async () => {
    vi.useFakeTimers();
    const { shared, clock } = stored(-60);
    const t = setup({ '/token': never }, shared, clock);
    const result = t.services.session.getToken();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await result).toEqual({ kind: 'unavailable' });
    expect(t.paths().filter((path) => path === '/token').length).toBeGreaterThan(1);
    expect(shared.values.has('casa.auth')).toBe(true);
  });
});

describe('a refresh refused after a sign-out does not change the notice', () => {
  const refusal = () => supabaseError(400, 'refresh_token_not_found');
  const signedOut = (notice: string | null) => ({ status: 'signed_out', notice });

  /** Two signed-in tabs. The token then expires and tab A's refresh stays open. */
  async function refreshing() {
    const { shared, clock } = stored(900);
    const slow = held();
    let refreshes = 0;
    const routes = {
      ...signInRoutes,
      // Only the first is held; the revoke's own refresh is refused at once.
      '/token': () => (++refreshes === 1 ? slow.route() : refusal()),
    };
    const a = setup(routes, shared, clock);
    const b = setup(routes, shared, clock);
    a.services.session.start();
    b.services.session.start();
    await settle();
    shared.values.set('casa.auth', JSON.stringify(sessionBody(-60)));
    const pending = a.services.session.getToken();
    await settle();
    const refuse = async () => {
      slow.release(refusal());
      const result = await pending;
      await settle();
      return result;
    };
    return { a, b, refuse };
  }

  test.each([
    ['the Sign out button', 'a', null],
    ['the Sign out button in another tab', 'b', null],
    ['a switched-off account', 'a', 'inactive'],
    ['a switched-off account in another tab', 'b', 'inactive'],
  ] as const)('%s', async (_name, tab, notice) => {
    const t = await refreshing();
    const { session } = t[tab].services;
    await (notice ? session.end(notice) : t[tab].services.actions.signOut());

    expect(await t.refuse()).toEqual({ kind: 'none' });
    expect(t.a.services.session.getState()).toMatchObject(signedOut(notice));
    expect(t.b.services.session.getState()).toMatchObject(signedOut(notice));
  });

  test('during start-up', async () => {
    const { shared, clock } = stored(-60);
    const slow = held();
    let refreshes = 0;
    const t = setup(
      { ...signInRoutes, '/token': () => (++refreshes === 1 ? slow.route() : refusal()) },
      shared,
      clock,
    );
    t.services.session.start();
    await settle();
    await t.services.actions.signOut();
    slow.release(refusal());
    await settle();
    expect(t.services.session.getState()).toMatchObject(signedOut(null));
  });
});

test.each([505, 540, 599])(
  'a %i on refresh with an expired token keeps the session',
  async (status) => {
    vi.useFakeTimers();
    const { shared, clock } = stored(-60);
    const t = setup({ '/token': () => new Response(null, { status }) }, shared, clock);
    const result = t.services.session.getToken();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await result).toEqual({ kind: 'unavailable' });
    expect(shared.values.has('casa.auth')).toBe(true);
  },
);

describe('the publishable key goes in the apikey header', () => {
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;

  test('from the main client', async () => {
    const { shared, clock } = stored(-60);
    const t = setup(signInRoutes, shared, clock);
    await t.services.session.getToken();
    expect(t.requests.map((r) => [r.path, r.apikey])).toEqual([['/token', key]]);
  });

  test('from the temporary client', async () => {
    const t = setup({ '/token': () => supabaseError(400, 'invalid_credentials') });
    await t.services.actions.signIn(signIn);
    expect(t.requests.map((r) => [r.path, r.apikey])).toEqual([['/token', key]]);
  });
});

describe('Google sign-in with the real library', () => {
  const verifierKey = 'casa.auth.google-code-verifier';
  const on = { VITE_GOOGLE_SIGN_IN: 'on' };

  function page(search = '') {
    const assigned: string[] = [];
    return {
      assigned,
      win: {
        location: {
          pathname: '/google-callback',
          search,
          hash: '',
          origin: 'http://app.test',
          assign: (url: string) => void assigned.push(url),
        },
        history: { state: null, replaceState: () => {} },
        navigator: { onLine: true },
      },
    };
  }

  /** Starts on one page load and returns the storage a second one will find. */
  async function started() {
    const shared = new SharedStorage();
    const tabStorage = new SharedStorage();
    const first = setup(signInRoutes, shared, new Clock(), { tabStorage, extra: on });
    const start = page();
    expect(await first.services.google.start(start.win)).toEqual({ kind: 'redirecting' });
    return { first, shared, tabStorage, url: new URL(start.assigned[0]!) };
  }

  function comeBack(
    from: { shared: SharedStorage; tabStorage: SharedStorage },
    routes: Record<string, Route> = signInRoutes,
  ) {
    return setup(routes, from.shared, new Clock(), { tabStorage: from.tabStorage, extra: on });
  }

  test('passes the setting and the Google actions on', () => {
    expect(setup({}).services.googleSignIn).toBe(false);
    const { services } = setup({}, new SharedStorage(), new Clock(), { extra: on });
    expect(services.googleSignIn).toBe(true);
    expect(services.google).toMatchObject({ start: expect.any(Function), finish: expect.any(Function) });
  });

  test('start sends nothing and keeps only the verifier, in tab storage', async () => {
    const { first, shared, tabStorage, url } = await started();
    expect(first.requests).toEqual([]);
    expect(shared.values.size).toBe(0);
    expect([...tabStorage.values.keys()]).toEqual([verifierKey]);
    expect(url.origin + url.pathname).toBe('https://example.supabase.co/auth/v1/authorize');
    const verifier = JSON.parse(tabStorage.values.get(verifierKey)!) as string;
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      provider: 'google',
      redirect_to: 'http://app.test/google-callback',
      prompt: 'select_account',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 's256',
    });
  });

  test('a second page load exchanges the code, and only then stores a session', async () => {
    const before = await started();
    const verifier = JSON.parse(before.tabStorage.values.get(verifierKey)!) as string;
    let atMe: unknown;
    const t = comeBack(before, {
      ...signInRoutes,
      '/api/me': () => {
        atMe = [[...before.shared.values.keys()], [...before.tabStorage.values.keys()]];
        return Response.json({ name: 'Ana', role: 'customer' });
      },
    });
    t.services.session.start();

    expect(await t.services.google.finish(page('?code=code-1').win)).toEqual({
      kind: 'signed_in',
      home: 'appointments',
    });
    expect(t.requests[0]).toMatchObject({
      path: '/token',
      body: { auth_code: 'code-1', code_verifier: verifier },
      apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    });
    expect(atMe).toEqual([[], []]);
    expect([...before.shared.values.keys()].sort()).toEqual(['casa.auth', 'casa.lastActivity']);
    expect(before.tabStorage.values.size).toBe(0);
    expect(t.paths()).not.toContain('/logout');
  });

  test.each<[string, Record<string, Route>, string]>([
    ['switched off', { '/api/me': () => fail(403, 'account_inactive') }, 'inactive'],
    ['unverified', { '/api/me': () => fail(403, 'email_unverified') }, 'unverified'],
    ['no profile', { '/api/me': () => fail(403, 'no_profile') }, 'no_profile'],
    ['our API at its limit', { '/api/me': () => fail(429, 'rate_limited') }, 'rate_limited'],
    ['our API down', { '/api/me': () => new Response(null, { status: 503 }) }, 'unavailable'],
    ['used code', { '/token': () => supabaseError(404, 'flow_state_not_found') }, 'failed'],
    ['captcha', { '/token': () => supabaseError(400, 'captcha_failed') }, 'failed'],
    ['Supabase at its limit', { '/token': () => supabaseError(429, 'over_request_rate_limit') }, 'rate_limited'],
    ['Supabase down', { '/token': () => new Response(null, { status: 503 }) }, 'unavailable'],
    ['Supabase 500', { '/token': () => supabaseError(500, 'unexpected_failure') }, 'error'],
    [
      'no network',
      {
        '/token': () => {
          throw new TypeError('offline');
        },
      },
      'unavailable',
    ],
  ])('%s: no session stays anywhere', async (_name, routes, kind) => {
    const before = await started();
    const t = comeBack(before, { ...signInRoutes, ...routes });
    t.services.session.start();
    expect(await t.services.google.finish(page('?code=code-1').win)).toMatchObject({ kind });
    expect(before.shared.values.size).toBe(0);
    expect(before.tabStorage.values.size).toBe(0);
  });

  test('a return without the verifier fails without asking Supabase', async () => {
    const t = setup(signInRoutes, new SharedStorage(), new Clock(), { extra: on });
    expect(await t.services.google.finish(page('?code=code-1').win)).toEqual({ kind: 'failed' });
    expect(t.requests).toEqual([]);
  });
});
