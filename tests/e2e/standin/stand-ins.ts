// Stands in for Supabase Auth, Cloudflare Turnstile, Google and our API, all inside the
// browser. A request to anywhere else fails the test, and so does a page error or a
// security policy violation.
//
// These show how the app behaves for given answers. They do not show that the real
// services answer that way.

import { type BrowserContext, expect, type Page, type Route, test as base } from '@playwright/test';
import type { ErrorCode, Home, Role } from '../../../shared/api.ts';
import { HOMES, ROLE_HOME } from '../../../shared/roles.ts';
import { CatalogueStandIn } from './catalogue-data.ts';
import { APP_OFF, APP_ON, SUPABASE_URL } from './env.ts';
import { HoursStandIn } from './hours-data.ts';

export const PASSWORD = 'correct-horse-battery';

export interface Account {
  email: string;
  name: string;
  role: Role;
  status: 'ok' | 'unverified' | 'inactive' | 'no_profile';
  /** PASSWORD unless a reset changed it. */
  password?: string;
}

export const person = (role: Role, extra: Partial<Account> = {}): Account => ({
  email: `${role}@casa-test.invalid`,
  name: `Sample ${role}`,
  role,
  status: 'ok',
  ...extra,
});

/** An answer to give instead of the usual one. 'offline' fails the request. */
export type Fault = 'offline' | { status: number; code?: string };

export type AuthCall =
  | 'signup'
  | 'resend'
  | 'recover'
  | 'password'
  | 'pkce'
  | 'refresh'
  /** Using an email link. */
  | 'verify'
  /** Saving a new password. */
  | 'update';
const AUTH_CALLS: AuthCall[] = [
  'signup',
  'resend',
  'recover',
  'password',
  'pkce',
  'refresh',
  'verify',
  'update',
];

const REFERENCE = '7KQ2M9XA';
const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

export class World {
  accounts = new Map<string, Account>(
    (['super_admin', 'admin', 'receptionist', 'therapist', 'customer'] as const).map((role) => {
      const account = person(role);
      return [account.email, account];
    }),
  );
  /** Every request to Supabase Auth, oldest first. */
  authCalls: { call: AuthCall; body: Record<string, unknown> }[] = [];
  apiCalls: string[] = [];
  /** The services and add-ons, and what was asked of them. */
  catalogue = new CatalogueStandIn();
  /** Opening hours, and what was asked of them. */
  hours = new HoursStandIn();
  /** Where the app sent the browser to start Google sign-in. */
  authorizeUrls: URL[] = [];
  authFaults: Partial<Record<AuthCall, Fault>> = {};
  apiFault: Fault | null = null;
  /** Who the stand-in Google signs in. */
  googleEmail = 'customer@casa-test.invalid';
  /** 'stay' answers with nothing, so the browser remains on the app. */
  google: 'page' | 'stay' = 'page';
  captcha: 'auto' | 'manual' | 'blocked' = 'auto';
  /** While set, Auth answers wait for it. */
  private gate: Promise<void> | null = null;
  private apiGate: Promise<void> | null = null;
  private usedCodes = new Set<string>();
  /** Email links not yet used: the confirm token or reset hash, and whose it is. */
  private links = new Map<string, string>();
  private linkCount = 0;
  readonly unexpected: string[] = [];
  readonly problems: string[] = [];

  add(account: Account) {
    this.accounts.set(account.email, account);
    return account;
  }

  /** The address the "Confirm sign up" email would carry. */
  confirmLink(email: string) {
    const token = String(1_000_000_000 + ++this.linkCount);
    this.links.set(token, email);
    return `/confirm-email#token=${token}`;
  }

  /** The address the "Reset password" email would carry. */
  resetLink(email: string) {
    const hash = `hash${++this.linkCount}abcdef`;
    this.links.set(hash, email);
    return `/reset-password#token_hash=${hash}`;
  }

  /** As after an hour: the link no longer works. */
  expire(link: string) {
    this.links.delete(link.split('=')[1]!);
  }

  /** Holds every Auth answer until the returned function is called. */
  hold(): () => void {
    let release!: () => void;
    this.gate = new Promise((resolve) => (release = resolve));
    return () => {
      this.gate = null;
      release();
    };
  }

  /** Holds every API answer until the returned function is called. */
  holdApi(): () => void {
    let release!: () => void;
    this.apiGate = new Promise((resolve) => (release = resolve));
    return () => {
      this.apiGate = null;
      release();
    };
  }

  calls(call: AuthCall) {
    return this.authCalls.filter((entry) => entry.call === call);
  }

  private user(email: string) {
    return { id: `id-${email}`, aud: 'authenticated', role: 'authenticated', email };
  }

  session(email: string) {
    const expires = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
    const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: `id-${email}`, email, exp: expires, role: 'authenticated' })}.c2ln`;
    return {
      access_token: token,
      refresh_token: `refresh-${email}`,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: expires,
      user: this.user(email),
    };
  }

  private emailIn(authorization: string | undefined): string | null {
    const payload = authorization?.replace('Bearer ', '').split('.')[1];
    if (!payload) return null;
    return (JSON.parse(Buffer.from(payload, 'base64url').toString()) as { email: string }).email;
  }

  private async auth(route: Route, url: URL) {
    const request = route.request();
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    };
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    const refuse = (status: number, code?: string) =>
      json({ code: status, error_code: code, msg: 'SECRET-PROVIDER-TEXT' }, status);
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    const path = url.pathname.replace('/auth/v1/', '');
    if (path === 'authorize') {
      this.authorizeUrls.push(url);
      if (this.google === 'stay') return route.fulfill({ status: 204 });
      const back = url.searchParams.get('redirect_to')!;
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><title>Stand-in Google</title><h1>Choose an account</h1>
          <p><a href="${back}?code=code-${this.authorizeUrls.length}">Use this account</a></p>
          <p><a href="${back}?error=access_denied&error_description=SECRET-PROVIDER-TEXT">Cancel</a></p>`,
      });
    }
    if (path === 'user' && request.method() === 'GET') {
      return json(this.user(this.emailIn(request.headers().authorization)!));
    }
    if (path === 'logout') return route.fulfill({ status: 204, headers: cors });

    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    const grant = url.searchParams.get('grant_type');
    const call = (
      path === 'token'
        ? grant === 'refresh_token'
          ? 'refresh'
          : grant
        : path === 'user'
          ? 'update'
          : path
    ) as AuthCall;
    if (!AUTH_CALLS.includes(call)) {
      this.unexpected.push(request.url());
      return route.abort();
    }
    this.authCalls.push({ call, body });
    await this.gate;

    const fault = this.authFaults[call];
    if (fault === 'offline') return route.abort('internetdisconnected');
    if (fault) return refuse(fault.status, fault.code);

    if (call === 'signup') return json({ ...this.user(body.email as string), identities: [] });
    if (call === 'resend' || call === 'recover') return json({});
    if (call === 'refresh') {
      return json(this.session((body.refresh_token as string).replace('refresh-', '')));
    }
    if (call === 'pkce') {
      const code = body.auth_code as string;
      if (this.usedCodes.has(code)) return refuse(404, 'flow_state_not_found');
      this.usedCodes.add(code);
      return json(this.session(this.googleEmail));
    }
    if (call === 'verify') {
      const token = (body.token ?? body.token_hash) as string;
      const owner = this.links.get(token);
      // A confirm token works only with its own email.
      if (!owner || (body.type === 'email' && body.email !== owner)) {
        return refuse(403, 'otp_expired');
      }
      this.links.delete(token);
      const verified = this.accounts.get(owner);
      if (verified?.status === 'unverified') verified.status = 'ok';
      return json(this.session(owner));
    }
    if (call === 'update') {
      const email = this.emailIn(request.headers().authorization)!;
      const owner = this.accounts.get(email);
      const password = body.password as string;
      if (password === (owner?.password ?? PASSWORD)) return refuse(422, 'same_password');
      if (owner) owner.password = password;
      return json(this.user(email));
    }
    const account = this.accounts.get(body.email as string);
    if (!account || body.password !== (account.password ?? PASSWORD)) {
      return refuse(400, 'invalid_credentials');
    }
    if (account.status === 'unverified') return refuse(400, 'email_not_confirmed');
    return json(this.session(account.email));
  }

  private async api(route: Route, url: URL) {
    this.apiCalls.push(url.pathname);
    await this.apiGate;
    const refuse = (status: number, code: ErrorCode) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'X-Reference-Code': REFERENCE },
        body: JSON.stringify({ error: { code, message: 'x', reference: REFERENCE } }),
      });

    if (this.apiFault === 'offline') return route.abort('internetdisconnected');
    if (this.apiFault) return refuse(this.apiFault.status, this.apiFault.code as ErrorCode);

    const email = this.emailIn(route.request().headers().authorization);
    const account = email ? this.accounts.get(email) : undefined;
    if (!email) return refuse(401, 'unauthenticated');
    if (!account || account.status === 'no_profile') return refuse(403, 'no_profile');
    if (account.status === 'inactive') return refuse(403, 'account_inactive');
    if (account.status === 'unverified') return refuse(403, 'email_unverified');

    const { name, role } = account;
    if (url.pathname === '/api/me') return route.fulfill({ json: { name, role } });
    if (url.pathname.startsWith('/api/admin/')) {
      if (role !== 'admin' && role !== 'super_admin') return refuse(403, 'forbidden');
      if (/^\/api\/admin\/hours(\/|$)/.test(url.pathname)) {
        return this.hours.handle(route, url, email);
      }
      return this.catalogue.handle(route, url.pathname);
    }
    const home = url.pathname.replace('/api/home/', '') as Home;
    if (!(home in HOMES)) return refuse(404, 'not_found');
    if (!HOMES[home].roles.includes(role)) return refuse(403, 'forbidden');
    return route.fulfill({ json: { home, name, role } });
  }

  private turnstile(route: Route) {
    if (this.captcha === 'blocked') return route.abort();
    // Stands in for Cloudflare's widget: a button that gives a token.
    return route.fulfill({
      contentType: 'text/javascript',
      body: `(() => {
        const auto = ${this.captcha === 'auto'};
        let count = 0; const widgets = {};
        const solve = (id) => widgets[id].callback('token-' + ++count);
        window.turnstile = {
          render(container, options) {
            const id = 'w' + ++count; widgets[id] = options;
            const button = document.createElement('button');
            button.type = 'button'; button.textContent = 'Stand-in check';
            button.addEventListener('click', () => solve(id));
            container.append(button); widgets[id].box = button;
            if (auto) setTimeout(() => solve(id), 0);
            return id;
          },
          reset(id) { if (auto) setTimeout(() => solve(id), 0); },
          remove(id) { widgets[id].box.remove(); },
        };
        window.standinCaptcha = {
          // What followed "#" in the address when this script ran.
          hashOnLoad: location.hash,
          expire: () => Object.values(widgets).at(-1)['expired-callback'](),
          solve: () => solve(Object.keys(widgets).at(-1)),
        };
      })();`,
    });
  }

  async attach(context: BrowserContext) {
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === APP_ON || url.origin === APP_OFF) {
        return url.pathname.startsWith('/api/') ? this.api(route, url) : route.continue();
      }
      if (url.origin === SUPABASE_URL && url.pathname.startsWith('/auth/v1/')) {
        return this.auth(route, url);
      }
      if (url.href.startsWith('https://challenges.cloudflare.com/turnstile/v0/api.js')) {
        return this.turnstile(route);
      }
      this.unexpected.push(url.href);
      return route.abort();
    });
    await context.addInitScript(() =>
      document.addEventListener('securitypolicyviolation', (event) =>
        console.error(`Content Security Policy: ${event.violatedDirective} ${event.blockedURI}`),
      ),
    );
    context.on('weberror', (error) => this.problems.push(error.error().message));
    context.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) this.problems.push(message.text());
    });
  }
}

export const test = base.extend<{ world: World }>({
  world: [
    async ({ context }, use) => {
      const world = new World();
      await world.attach(context);
      await use(world);
      expect(world.unexpected, 'requests to somewhere without a stand-in').toEqual([]);
      expect(world.problems, 'page errors and policy violations').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

// Helpers shared by the tests.

export const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });
export const emailBox = (page: Page) => page.getByLabel('Email', { exact: true });
export const passwordBox = (page: Page) => page.getByLabel('Password', { exact: true });
export const signInButton = (page: Page) =>
  page.getByRole('button', { name: 'Sign in', exact: true });
export const googleButton = (page: Page) =>
  page.getByRole('button', { name: 'Continue with Google' });

/** Waits for the stand-in security check to have given its token. */
export const captchaReady = (page: Page) =>
  expect(page.getByRole('button', { name: 'Stand-in check' })).toBeVisible();

export async function fillSignIn(page: Page, email: string, password = PASSWORD) {
  await emailBox(page).fill(email);
  await passwordBox(page).fill(password);
  await captchaReady(page);
  await signInButton(page).click();
}

/** Signs in through the form and waits for the home page. */
export async function signIn(page: Page, account: Account) {
  await page.goto('/sign-in');
  await fillSignIn(page, account.email);
  await page.waitForURL(`**${HOMES[ROLE_HOME[account.role]].path}`);
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

/** Everything the page keeps: both storages, cookies and the history entry. */
export const kept = async (page: Page) => {
  const inPage = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state, location.href]),
  );
  return inPage + JSON.stringify(await page.context().cookies());
};

export async function expectNoSession(page: Page) {
  const everything = await kept(page);
  expect(everything).not.toContain('access_token');
  expect(everything).not.toContain('refresh-');
}
