// The real supabase-js library against a stand-in for the network. Nothing is contacted.
import { describe, expect, test } from 'vitest';
import { readConfig } from '../../../src/auth/config.ts';
import { createAuthServices } from '../../../src/auth/services.ts';
import { Clock, MINUTE, SharedStorage } from './fakes.ts';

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

type Route = (body: Record<string, unknown>) => Response;

function setup(routes: Record<string, Route>, shared = new SharedStorage(), clock = new Clock()) {
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), 'http://app.test');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    const path = url.pathname.replace('/auth/v1', '');
    requests.push({ path, body });
    const route = routes[path];
    if (!route) throw new TypeError(`no stand-in for ${path}`);
    return route(body);
  };
  const storage = shared.forTab({});
  const services = createAuthServices(env, { storage, fetch, now: clock.now });
  return { services, requests, shared, clock, paths: () => requests.map((r) => r.path) };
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
    expect(t.paths()).toContain('/logout');
  });

  test('start-up after 120 idle minutes does not show a signed-in state', async () => {
    const shared = new SharedStorage();
    const clock = new Clock();
    shared.values.set('casa.auth', JSON.stringify(sessionBody()));
    shared.values.set('casa.lastActivity', String(clock.now() - 121 * MINUTE));
    const t = setup(signInRoutes, shared, clock);
    t.services.session.start();
    expect(t.services.session.getState()).toMatchObject({ notice: 'inactivity' });
    await t.services.session.check();
    expect(shared.values.has('casa.auth')).toBe(false);
    expect(t.paths()).toEqual(['/logout']);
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
