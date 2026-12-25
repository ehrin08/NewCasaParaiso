import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { createApiClient } from '../../../src/auth/api.ts';
import { fail, fakeFetch, me, MINUTE, ok, openTab, session, signedInTab } from './fakes.ts';

const browserCode = expect.stringMatching(/^B-/);

async function setup(...replies: (Response | Error)[]) {
  const tab = await signedInTab();
  const server = fakeFetch(...replies);
  const api = createApiClient({ fetch: server.fetch, session: tab.controller });
  return { ...tab, api, server };
}

describe('requests', () => {
  test('send the access token as a bearer token', async () => {
    const { api, server } = await setup(me());
    expect(await api.getMe()).toEqual({ kind: 'ok', data: { name: 'Ana', role: 'customer' } });
    expect(server.calls).toEqual([{ path: '/api/me', authorization: 'Bearer access-1' }]);
  });

  test('ask for a home page', async () => {
    const body = { home: 'appointments', name: 'Ana', role: 'customer' };
    const { api, server } = await setup(ok(body));
    expect(await api.getHome('appointments')).toEqual({ kind: 'ok', data: body });
    expect(server.calls[0]!.path).toBe('/api/home/appointments');
  });

  test('without a session: the 401 page, with a browser code, and nothing sent', async () => {
    const tab = openTab();
    tab.controller.start();
    const server = fakeFetch(me());
    const api = createApiClient({ fetch: server.fetch, session: tab.controller });
    expect(await api.getMe()).toEqual({ kind: 'unauthenticated', reference: browserCode });
    expect(server.calls).toEqual([]);
  });

  test('check for inactivity first', async () => {
    const { api, server, clock } = await setup(me());
    clock.advance(120 * MINUTE);
    expect(await api.getMe()).toEqual({ kind: 'signed_out', reason: 'inactivity' });
    expect(server.calls).toEqual([]);
  });

  test('are not activity', async () => {
    const { api, shared, clock } = await setup(me());
    const before = shared.values.get('casa.lastActivity');
    clock.advance(30 * MINUTE);
    await api.getMe();
    expect(shared.values.get('casa.lastActivity')).toBe(before);
  });
});

describe('section 4 table: 401', () => {
  test('refreshes once and repeats', async () => {
    const { api, auth, server } = await setup(fail(401, 'unauthenticated'), me());
    expect(await api.getMe()).toMatchObject({ kind: 'ok' });
    expect(server.calls.map((c) => c.authorization)).toEqual([
      'Bearer access-1',
      'Bearer access-2',
    ]);
    expect(auth.calls.filter((c) => c === 'refreshSession')).toHaveLength(1);
  });

  test('a second 401 clears the session: "ended"', async () => {
    const { api, auth, server, shared, controller } = await setup(fail(401, 'unauthenticated'));
    expect(await api.getMe()).toEqual({ kind: 'signed_out', reason: 'ended' });
    expect(server.calls).toHaveLength(2);
    expect(auth.calls.filter((c) => c === 'refreshSession')).toHaveLength(1);
    expect(shared.values.has('casa.auth')).toBe(false);
    expect(controller.getState()).toMatchObject({ notice: 'ended' });
  });

  test('a refused refresh clears the session without repeating', async () => {
    const { api, auth, server, shared } = await setup(fail(401, 'unauthenticated'));
    auth.refreshResult = { session: null, error: new AuthApiError('x', 400, 'session_expired') };
    expect(await api.getMe()).toEqual({ kind: 'signed_out', reason: 'ended' });
    expect(server.calls).toHaveLength(1);
    expect(shared.values.has('casa.auth')).toBe(false);
  });

  test('a refresh that cannot reach the server is 503 and stays signed in', async () => {
    const { api, auth, shared } = await setup(fail(401, 'unauthenticated'));
    auth.refreshResult = { session: null, error: new AuthRetryableFetchError('offline', 0) };
    expect(await api.getMe()).toEqual({ kind: 'unavailable', reference: browserCode });
    expect(shared.values.has('casa.auth')).toBe(true);
  });
});

describe('section 4 table: 403', () => {
  test('account_inactive clears the session with the inactive notice', async () => {
    const { api, shared, controller } = await setup(fail(403, 'account_inactive'));
    expect(await api.getHome('appointments')).toEqual({ kind: 'signed_out', reason: 'inactive' });
    expect(shared.values.has('casa.auth')).toBe(false);
    expect(controller.getState()).toMatchObject({ notice: 'inactive' });
  });

  test('email_unverified clears the session and goes to Check your email', async () => {
    const { api, shared, controller } = await setup(fail(403, 'email_unverified'));
    expect(await api.getMe()).toEqual({ kind: 'email_unverified', email: 'ana@example.com' });
    expect(shared.values.has('casa.auth')).toBe(false);
    expect(controller.getState()).toEqual({
      status: 'signed_out',
      notice: null,
      checkEmail: 'ana@example.com',
    });
  });

  test.each(['no_profile', 'forbidden'] as const)('%s keeps the person signed in', async (code) => {
    const { api, shared, controller } = await setup(fail(403, code));
    expect(await api.getMe()).toEqual({ kind: code, reference: '7KQ2M9XA' });
    expect(shared.values.has('casa.auth')).toBe(true);
    expect(controller.getState()).toEqual({ status: 'signed_in' });
  });

  test('any other 403 is forbidden', async () => {
    const { api } = await setup(new Response('blocked', { status: 403 }));
    expect(await api.getMe()).toEqual({ kind: 'forbidden', reference: browserCode });
  });
});

describe('other answers', () => {
  test.each([
    [404, 'not_found', 'not_found'],
    [429, 'rate_limited', 'rate_limited'],
    [500, 'internal', 'internal'],
    [503, 'unavailable', 'unavailable'],
    [502, 'x', 'unavailable'],
    [504, 'x', 'unavailable'],
    [501, 'x', 'unavailable'],
    [522, 'x', 'unavailable'],
    [418, 'x', 'internal'],
  ])('%i gives %s with the server code', async (status, code, kind) => {
    const { api, controller } = await setup(fail(status, code));
    expect(await api.getMe()).toEqual({ kind, reference: '7KQ2M9XA' });
    expect(controller.getState()).toEqual({ status: 'signed_in' });
  });

  test('a network failure is 503', async () => {
    const { api, controller } = await setup(new TypeError('Failed to fetch'));
    expect(await api.getMe()).toEqual({ kind: 'unavailable', reference: browserCode });
    expect(controller.getState()).toEqual({ status: 'signed_in' });
  });

  test('uses the header code when the body is not ours', async () => {
    const { api } = await setup(
      new Response('<html>', { status: 500, headers: { 'X-Reference-Code': 'ABCD2345' } }),
    );
    expect(await api.getMe()).toEqual({ kind: 'internal', reference: 'ABCD2345' });
  });

  test.each([
    ['not JSON', new Response('<!doctype html>')],
    ['no name', ok({ role: 'customer' })],
    ['an unknown role', ok({ name: 'Ana', role: 'root' })],
  ])('a 200 that is %s is an error', async (_name, reply) => {
    const { api } = await setup(reply);
    expect(await api.getMe()).toEqual({ kind: 'internal', reference: browserCode });
  });

  test('the role is never stored', async () => {
    const { api, shared } = await setup(me('admin'));
    await api.getMe();
    expect([...shared.values.values()].join()).not.toContain('admin');
  });
});

describe('a late answer for someone who is no longer signed in here', () => {
  const storedAs = (id: string) =>
    JSON.stringify({ ...session(`access-${id}`), user: { id, email: `${id}@example.com` } });

  /** A asks; before answer number `at` arrives, `then` changes the stored session. */
  async function setupSwitch(at: number, then: string | null, ...replies: Response[]) {
    const tab = await signedInTab();
    tab.storage.setItem('casa.auth', storedAs('a'));
    await tab.controller.check();
    // A refresh keeps the same person.
    tab.auth.refreshResult = {
      session: { ...session('access-a2'), user: { id: 'a', email: 'a@example.com' } },
      error: null,
    };
    const server = fakeFetch(...replies);
    let count = 0;
    const fetch: typeof server.fetch = async (input, init) => {
      const reply = await server.fetch(input, init);
      if (++count === at) {
        if (then === null) await tab.controller.signOut();
        else tab.storage.setItem('casa.auth', then);
      }
      return reply;
    };
    const api = createApiClient({ fetch, session: tab.controller });
    return { ...tab, api, server };
  }
  const late = { kind: 'signed_out', reason: 'ended' };

  test.each([
    ['account_inactive', 1, [fail(403, 'account_inactive')]],
    ['email_unverified', 1, [fail(403, 'email_unverified')]],
    ['a second 401', 2, [fail(401, 'unauthenticated')]],
  ] as const)('%s does not end the next person’s session', async (_name, at, replies) => {
    const t = await setupSwitch(at, storedAs('b'), ...replies);
    expect(await t.api.getMe()).toEqual(late);
    expect(t.shared.values.get('casa.auth')).toBe(storedAs('b'));
    expect(t.controller.getState()).toEqual({ status: 'signed_in', userId: 'b' });
  });

  test('a 401 is not repeated with the next person’s token', async () => {
    const t = await setupSwitch(1, storedAs('b'), fail(401, 'unauthenticated'), me());
    t.auth.refreshResult = { session: null, error: null };
    t.auth.refreshSession = async () => ({
      data: { session: { ...session('access-b'), user: { id: 'b', email: 'b@example.com' } } },
      error: null,
    });
    expect(await t.api.getMe()).toEqual(late);
    expect(t.server.calls).toHaveLength(1);
  });

  test('a refusal after signing out adds no notice', async () => {
    const t = await setupSwitch(1, null, fail(403, 'account_inactive'));
    expect(await t.api.getMe()).toEqual(late);
    expect(t.controller.getState()).toEqual({ status: 'signed_out', notice: null, checkEmail: null });
  });
});
