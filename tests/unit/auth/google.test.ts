// "Continue with Google" with stand-ins for the Google client and the Worker
// (decision 0003, section 3). The real library is tried in services.test.ts.
import { AuthApiError, AuthPKCECodeVerifierMissingError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import {
  createVerifierStorage,
  GOOGLE_STORAGE_KEY,
  type GoogleAuth,
} from '../../../src/auth/clients.ts';
import { createGoogleSignIn, type GoogleWindow } from '../../../src/auth/google.ts';
import { fail, flowSetup, me, MINUTE, neverReachedMain, session } from './fakes.ts';

const ORIGIN = 'http://app.test';
const PROVIDER_TEXT = 'PROVIDER-SECRET-TEXT';
const AUTHORIZE = 'https://example.supabase.co/auth/v1/authorize?provider=google';
const apiError = (status: number, code?: string) => new AuthApiError(PROVIDER_TEXT, status, code);

function fakeWindow({ search = '', hash = '', onLine = true } = {}) {
  const assigned: string[] = [];
  const replaced: [unknown, string][] = [];
  const win: GoogleWindow = {
    location: {
      pathname: '/google-callback',
      search,
      hash,
      origin: ORIGIN,
      assign: (url) => assigned.push(url),
    },
    history: {
      state: { kept: 1 },
      replaceState: (state, _unused, url) => replaced.push([state, url]),
    },
    navigator: { onLine },
  };
  return { win, assigned, replaced };
}

const returned = () => fakeWindow({ search: '?code=code-1' });

async function setup({ enabled = true, replies = [] as (Response | Error)[] } = {}) {
  const t = await flowSetup(...replies);
  const reply: {
    start: { url: string | null; error: unknown } | Error;
    exchange: { session?: ReturnType<typeof session>; error?: unknown } | Error;
  } = {
    start: { url: AUTHORIZE, error: null },
    exchange: { session: session('google') },
  };
  const startArgs: unknown[] = [];
  const codes: string[] = [];
  let googleClients = 0;
  const google = (): GoogleAuth => {
    googleClients += 1;
    return {
      async signInWithOAuth(credentials) {
        t.log.push('google.signInWithOAuth');
        startArgs.push(credentials);
        if (reply.start instanceof Error) throw reply.start;
        return { data: { url: reply.start.url }, error: reply.start.error };
      },
      async exchangeCodeForSession(code) {
        t.log.push('google.exchange');
        codes.push(code);
        if (reply.exchange instanceof Error) throw reply.exchange;
        return {
          data: { session: reply.exchange.session ?? null },
          error: reply.exchange.error ?? null,
        };
      },
      async signOut(options) {
        t.log.push(`google.signOut ${options.scope}`);
        return { error: null };
      },
    };
  };
  const tabValues = new Map<string, string>();
  const tabStorage = {
    getItem: (key: string) => tabValues.get(key) ?? null,
    setItem: (key: string, value: string) => void tabValues.set(key, value),
    removeItem: (key: string) => void tabValues.delete(key),
  };
  /** As the app starts again in the same tab: a new page load. */
  const load = (storage = tabStorage) =>
    createGoogleSignIn({ ...t.deps, google, enabled, tabStorage: storage });
  return {
    ...t,
    tabValues,
    tabStorage,
    load,
    reply,
    startArgs,
    codes,
    googleClientCount: () => googleClients,
    google: load(),
  };
}

describe('where the Google client keeps things', () => {
  const verifierKey = 'casa.auth.google-code-verifier';

  function tab() {
    const values = new Map<string, string>();
    return {
      values,
      storage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
      },
    };
  }

  test('only the verifier goes to tab storage', () => {
    const { values, storage } = tab();
    const google = createVerifierStorage(storage);
    const others = [GOOGLE_STORAGE_KEY, `${GOOGLE_STORAGE_KEY}-flow-ab-code-verifier`, `${GOOGLE_STORAGE_KEY}-flows-code-verifier`];
    for (const key of [...others, verifierKey]) google.setItem(key, `value of ${key}`);

    expect([...values.keys()]).toEqual([verifierKey]);
    for (const key of others) expect(google.getItem(key)).toBe(`value of ${key}`);
    expect(google.getItem(verifierKey)).toBe(`value of ${verifierKey}`);
    for (const key of [...others, verifierKey]) google.removeItem(key);
    for (const key of [...others, verifierKey]) expect(google.getItem(key)).toBeNull();
    expect(values.size).toBe(0);
  });

  test('a new client sees the verifier and nothing else', () => {
    const { storage } = tab();
    const first = createVerifierStorage(storage);
    first.setItem(GOOGLE_STORAGE_KEY, 'session');
    first.setItem(verifierKey, 'verifier');
    const second = createVerifierStorage(storage);
    expect(second.getItem(GOOGLE_STORAGE_KEY)).toBeNull();
    expect(second.getItem(verifierKey)).toBe('verifier');
  });
});

describe('start', () => {
  test('asks for the account chooser and our return address, then leaves', async () => {
    const t = await setup();
    const w = fakeWindow();
    expect(await t.google.start(w.win)).toEqual({ kind: 'redirecting' });
    expect(t.startArgs).toEqual([
      {
        provider: 'google',
        options: {
          redirectTo: `${ORIGIN}/google-callback`,
          queryParams: { prompt: 'select_account' },
          skipBrowserRedirect: true,
        },
      },
    ]);
    expect(w.assigned).toEqual([AUTHORIZE]);
  });

  test('each press uses a new client', async () => {
    const t = await setup();
    await t.google.start(fakeWindow().win);
    await t.google.start(fakeWindow().win);
    expect(t.googleClientCount()).toBe(2);
  });

  test('clears a notice left from before', async () => {
    const t = await setup();
    await t.controller.end('inactive');
    await t.google.start(fakeWindow().win);
    expect(t.controller.getState()).toMatchObject({ notice: null });
  });

  test('offline: stays on the page and calls nothing', async () => {
    const t = await setup();
    const w = fakeWindow({ onLine: false });
    expect(await t.google.start(w.win)).toEqual({ kind: 'unavailable' });
    expect(t.googleClientCount()).toBe(0);
    expect(w.assigned).toEqual([]);
  });

  test('setting off: an error with a browser code, and nothing is called', async () => {
    const t = await setup({ enabled: false });
    const w = fakeWindow();
    const result = await t.google.start(w.win);
    expect(result).toEqual({ kind: 'error', reference: expect.stringMatching(/^B-/) });
    expect(t.googleClientCount()).toBe(0);
    expect(w.assigned).toEqual([]);
  });

  test.each([
    ['an error', { url: AUTHORIZE, error: apiError(400, 'validation_failed') }],
    ['no address', { url: null, error: null }],
    ['a throw', new Error(PROVIDER_TEXT)],
  ])('%s gives an error without provider text', async (_name, reply) => {
    const t = await setup();
    t.reply.start = reply;
    const w = fakeWindow();
    const result = await t.google.start(w.win);
    expect(result).toEqual({ kind: 'error', reference: expect.stringMatching(/^B-/) });
    expect(JSON.stringify(result)).not.toContain(PROVIDER_TEXT);
    expect(w.assigned).toEqual([]);
  });
});

describe('finish', () => {
  test('exchange, then /api/me, then the main client; the Google client stays signed in', async () => {
    const t = await setup();
    const w = returned();
    expect(await t.google.finish(w.win)).toEqual({ kind: 'signed_in', home: 'appointments' });
    expect(t.log).toEqual(['google.exchange', 'GET /api/me', 'setSession']);
    expect(t.codes).toEqual(['code-1']);
    expect(t.server.calls[0]!.authorization).toBe('Bearer google');
    expect(t.controller.getState()).toEqual({ status: 'signed_in' });
  });

  test('the address is cleaned before any await', async () => {
    const t = await setup();
    const w = fakeWindow({ search: '?code=code-1&x=1', hash: '#y=2' });
    const finishing = t.google.finish(w.win);
    expect(w.replaced).toEqual([[{ kept: 1 }, '/google-callback']]);
    await finishing;
  });

  test('two calls while one runs share one exchange', async () => {
    const t = await setup();
    const w = returned();
    const [first, second] = await Promise.all([t.google.finish(w.win), t.google.finish(w.win)]);
    expect(second).toEqual(first);
    expect(first).toMatchObject({ kind: 'signed_in' });
    expect(t.codes).toHaveLength(1);
    expect(w.replaced).toHaveLength(1);
  });

  test('a later call starts again', async () => {
    const t = await setup();
    await t.google.finish(returned().win);
    await t.google.finish(returned().win);
    expect(t.codes).toHaveLength(2);
  });

  test.each([
    ['cancelled, in the query', { search: `?error=access_denied&error_description=${PROVIDER_TEXT}` }],
    ['cancelled, in the hash', { hash: `#error=access_denied&error_description=${PROVIDER_TEXT}` }],
    ['an error beside a code', { search: '?code=code-1', hash: '#error=server_error' }],
    ['no code', {}],
    ['an empty code', { search: '?code=' }],
  ])('%s: failed, without calling Supabase', async (_name, address) => {
    const t = await setup();
    const w = fakeWindow(address);
    expect(await t.google.finish(w.win)).toEqual({ kind: 'failed' });
    expect(w.replaced).toEqual([[{ kept: 1 }, '/google-callback']]);
    expect(t.googleClientCount()).toBe(0);
    expect(t.log).toEqual([]);
  });

  test('setting off: failed, without calling Supabase, and the address is still cleaned', async () => {
    const t = await setup({ enabled: false });
    const w = returned();
    expect(await t.google.finish(w.win)).toEqual({ kind: 'failed' });
    expect(w.replaced).toHaveLength(1);
    expect(t.googleClientCount()).toBe(0);
  });

  test.each([
    ['missing verifier', new AuthPKCECodeVerifierMissingError(), 'failed'],
    ['used code', apiError(404, 'flow_state_not_found'), 'failed'],
    ['expired', apiError(422, 'flow_state_expired'), 'failed'],
    ['wrong code', apiError(400, 'bad_code_verifier'), 'failed'],
    ['banned', apiError(400, 'user_banned'), 'failed'],
    ['another 4xx', apiError(499), 'failed'],
    ['captcha', apiError(400, 'captcha_failed'), 'failed'],
    ['captcha outside 4xx', apiError(500, 'captcha_failed'), 'failed'],
    ['429', apiError(429, 'over_request_rate_limit'), 'rate_limited'],
    ['429 without a code', apiError(429), 'rate_limited'],
    ['503', new AuthRetryableFetchError(PROVIDER_TEXT, 503), 'unavailable'],
    ['network failure', new AuthRetryableFetchError(PROVIDER_TEXT, 0), 'unavailable'],
    ['plain 500', new AuthRetryableFetchError(PROVIDER_TEXT, 500), 'error'],
  ])('exchange: %s gives %s', async (_name, error, kind) => {
    const t = await setup();
    t.reply.exchange = { error };
    const result = await t.google.finish(returned().win);
    expect(result).toMatchObject({ kind });
    expect(JSON.stringify(result)).not.toContain(PROVIDER_TEXT);
    expect(t.log).toEqual(['google.exchange']);
    expect(neverReachedMain(t)).toBe(true);
  });

  test('an exchange that throws gives an error without provider text', async () => {
    const t = await setup();
    t.reply.exchange = new Error(PROVIDER_TEXT);
    const result = await t.google.finish(returned().win);
    expect(result).toEqual({ kind: 'error', reference: expect.stringMatching(/^B-/) });
  });

  test.each([
    ['inactive', fail(403, 'account_inactive'), { kind: 'inactive' }],
    ['unverified', fail(403, 'email_unverified'), { kind: 'unverified', email: 'ana@example.com' }],
    ['no profile', fail(403, 'no_profile'), { kind: 'no_profile', reference: '7KQ2M9XA' }],
    ['limit', fail(429, 'rate_limited'), { kind: 'rate_limited' }],
    ['down', fail(503, 'unavailable'), { kind: 'unavailable' }],
    ['no network', new TypeError('offline'), { kind: 'unavailable' }],
    ['server error', fail(500, 'internal'), { kind: 'error', reference: '7KQ2M9XA' }],
  ])('/api/me %s: the Google session is discarded', async (_name, reply, expected) => {
    const t = await setup({ replies: [reply] });
    expect(await t.google.finish(returned().win)).toEqual(expected);
    expect(t.log).toEqual(['google.exchange', 'GET /api/me', 'google.signOut local']);
    expect(neverReachedMain(t)).toBe(true);
  });

  test('a hand-over that fails discards the Google session', async () => {
    const t = await setup({ replies: [me()] });
    t.auth.setSessionError = new AuthRetryableFetchError('offline', 0);
    expect(await t.google.finish(returned().win)).toEqual({ kind: 'unavailable' });
    expect(t.log.at(-1)).toBe('google.signOut local');
  });
});

describe('a failed return while signed in', () => {
  async function signedIn() {
    const t = await setup();
    await t.controller.handOver(session());
    t.log.length = 0;
    return t;
  }

  test.each([
    ['a page opened directly', fakeWindow()],
    ['a cancel', fakeWindow({ search: '?error=access_denied' })],
  ])('%s: already signed in, and nothing is done', async (_name, w) => {
    const t = await signedIn();
    expect(await t.google.finish(w.win)).toEqual({ kind: 'already_signed_in' });
    expect(t.log).toEqual([]);
    expect(t.shared.values.has('casa.auth')).toBe(true);
  });

  test('a used code: already signed in', async () => {
    const t = await signedIn();
    t.reply.exchange = { error: apiError(404, 'flow_state_not_found') };
    expect(await t.google.finish(returned().win)).toEqual({ kind: 'already_signed_in' });
    expect(t.shared.values.has('casa.auth')).toBe(true);
  });

  test('a stored session that has been idle too long: failed, and it is ended', async () => {
    const t = await signedIn();
    t.clock.advance(121 * MINUTE);
    expect(await t.google.finish(fakeWindow().win)).toEqual({ kind: 'failed' });
    expect(t.shared.values.has('casa.auth')).toBe(false);
  });
});

describe('finish never rejects', () => {
  const problem = { kind: 'error', reference: expect.stringMatching(/^B-/) };

  test('when the session cannot be stored', async () => {
    const t = await setup();
    t.auth.setSession = async () => {
      throw new Error('quota');
    };
    expect(await t.google.finish(returned().win)).toEqual(problem);
    expect(t.shared.values.has('casa.auth')).toBe(false);
  });

  test('when storage cannot even be read', async () => {
    const t = await setup();
    t.controller.check = async () => {
      throw new Error('blocked');
    };
    expect(await t.google.finish(fakeWindow().win)).toEqual(problem);
  });
});

describe("leaving from a screen that stays beside another person's session", () => {
  const MARKER = 'casa.stayBeside';
  const BEN = 'id-ben';
  const stored = (id: string) => JSON.stringify({ ...session(), user: { id } });
  const cancelled = () => fakeWindow({ search: '?error=access_denied' });

  async function beside() {
    const t = await setup();
    t.shared.values.set('casa.auth', stored(BEN));
    t.shared.values.set('casa.lastActivity', String(t.clock.now()));
    await t.controller.check();
    t.log.length = 0;
    return t;
  }

  /** Ana presses the button, and the app is loaded again. */
  async function returnedAfterLeaving() {
    const t = await beside();
    await t.google.start(fakeWindow().win, BEN);
    return { ...t, back: t.load() };
  }

  test('keeps only the user id, in this tab', async () => {
    const t = await beside();
    await t.google.start(fakeWindow().win, BEN);
    expect([...t.tabValues]).toEqual([[MARKER, BEN]]);
    expect(t.shared.values.get('casa.auth')).toBe(stored(BEN));
  });

  test('keeps nothing when the screen is not staying', async () => {
    const t = await beside();
    t.tabValues.set(MARKER, 'id-old');
    await t.google.start(fakeWindow().win);
    expect(t.tabValues.size).toBe(0);
  });

  test.each([
    ['offline', fakeWindow({ onLine: false }), { url: AUTHORIZE, error: null }],
    ['the redirect cannot start', fakeWindow(), { url: null, error: null }],
  ])('%s: keeps nothing', async (_name, w, reply) => {
    const t = await beside();
    t.reply.start = reply;
    await t.google.start(w.win, BEN);
    expect(t.tabValues.size).toBe(0);
  });

  test.each([
    ['a cancel', cancelled, undefined],
    ['a refused code', returned, apiError(400, 'bad_code_verifier')],
  ])('%s: failed, and their session is untouched', async (_name, w, error) => {
    const t = await returnedAfterLeaving();
    if (error) t.reply.exchange = { error };
    expect(await t.back.finish(w().win)).toEqual({ kind: 'failed' });
    expect(t.shared.values.get('casa.auth')).toBe(stored(BEN));
    expect(t.log.filter((entry) => entry.startsWith('revoke'))).toEqual([]);
  });

  test('loading only reads, so StrictMode making the services twice is safe', async () => {
    const t = await returnedAfterLeaving();
    expect(t.load().stayedBeside()).toBe(BEN);
    expect(t.load().stayedBeside()).toBe(BEN);
    expect(t.tabValues.get(MARKER)).toBe(BEN);
  });

  test('once taken out of storage, this page load still knows and the next does not', async () => {
    const t = await returnedAfterLeaving();
    t.back.removeStoredStay();
    t.back.removeStoredStay();
    expect(t.tabValues.size).toBe(0);
    expect(t.back.stayedBeside()).toBe(BEN);
    expect(t.load().stayedBeside()).toBeNull();
    expect(await t.back.finish(cancelled().win)).toEqual({ kind: 'failed' });
  });

  test('a completed return forgets it', async () => {
    const t = await returnedAfterLeaving();
    await t.back.finish(cancelled().win);
    expect(t.tabValues.size).toBe(0);
    expect(t.back.stayedBeside()).toBeNull();
    expect(await t.back.finish(cancelled().win)).toEqual({ kind: 'already_signed_in' });
  });

  test('Back to the page as it was left forgets it', async () => {
    const t = await beside();
    await t.google.start(fakeWindow().win, BEN);
    t.google.forgetStay();
    expect(t.tabValues.size).toBe(0);
  });

  test('a successful return replaces their session and forgets it', async () => {
    const t = await returnedAfterLeaving();
    expect(await t.back.finish(returned().win)).toMatchObject({ kind: 'signed_in' });
    expect(t.log).toContain('setSession');
    expect(t.tabValues.size).toBe(0);
    expect(t.back.stayedBeside()).toBeNull();
  });

  test('someone else signed in meanwhile: already signed in', async () => {
    const t = await returnedAfterLeaving();
    t.shared.values.set('casa.auth', stored('id-carl'));
    expect(await t.back.finish(cancelled().win)).toEqual({ kind: 'already_signed_in' });
  });

  test('signed out meanwhile: failed', async () => {
    const t = await returnedAfterLeaving();
    t.shared.values.delete('casa.auth');
    expect(await t.back.finish(cancelled().win)).toEqual({ kind: 'failed' });
  });

  test('a sign-out on this page forgets it', async () => {
    const t = await beside();
    await t.google.start(fakeWindow().win, BEN);
    await t.controller.signOut();
    expect(t.tabValues.size).toBe(0);
  });

  test('another person signing in forgets it', async () => {
    const t = await returnedAfterLeaving();
    await t.controller.check();
    t.shared.values.set('casa.auth', stored('id-carl'));
    await t.controller.check();
    expect(t.tabValues.size).toBe(0);
    expect(t.back.stayedBeside()).toBeNull();
  });

  test('blocked tab storage breaks nothing', async () => {
    const t = await beside();
    const blocked = () => {
      throw new Error('blocked');
    };
    const google = t.load({ getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(google.stayedBeside()).toBeNull();
    expect(await google.start(fakeWindow().win, BEN)).toEqual({ kind: 'redirecting' });
    google.removeStoredStay();
    expect(await google.finish(cancelled().win)).toEqual({ kind: 'already_signed_in' });
  });
});
