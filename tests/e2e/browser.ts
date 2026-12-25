// The browser side of the tests against casa-test. Every test fails if a page of ours
// breaks its security policy, or if it tries to send an email.
import { randomBytes } from 'node:crypto';
import {
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test as base,
} from '@playwright/test';
import {
  adminClient,
  createRun,
  randomPassword,
  type AdminClient,
} from '../../scripts/lib/accounts.ts';
import { Failed } from '../../scripts/lib/safe.ts';
import { type Db, openDb, reach, RUN_ID } from './casa-test.ts';

/** The addresses at Supabase that send a real email. No test may reach them. */
const SENDS_EMAIL = /\.supabase\.co\/auth\/v1\/(signup|resend|recover)/;
const BLOCKED = 'CSP-VIOLATION';

export interface Watch {
  attach(context: BrowserContext): Promise<void>;
  /** The directives our pages have broken, and our page errors, so far. */
  violations: string[];
}

export interface Accounts {
  admin: AdminClient;
  db: Db;
  /** A new made-up address, removed after the test. */
  email(): string;
  /** A new customer, made with the admin API, so nothing is sent. */
  customer(): Promise<{ email: string; password: string }>;
}

export const test = base.extend<{ watch: Watch; accounts: Accounts }>({
  watch: [
    async ({ context }, use, testInfo) => {
      const violations: string[] = [];
      const emails: string[] = [];
      const dropped: string[] = [];
      const watch: Watch = {
        violations,
        async attach(target) {
          await target.route(SENDS_EMAIL, (route) => {
            emails.push(new URL(route.request().url()).pathname);
            return route.abort('blockedbyclient');
          });
          await target.addInitScript((marker) => {
            // Cloudflare's frame has its own policy. Only our pages count.
            if (location.hostname !== 'localhost') return;
            document.addEventListener('securitypolicyviolation', (event) =>
              console.debug(marker, event.violatedDirective),
            );
          }, BLOCKED);
          target.on('console', (message) => {
            if (message.text().startsWith(BLOCKED)) violations.push(message.text());
          });
          target.on('weberror', (error) => violations.push(`page error ${error.error().name}`));
          target.on('requestfailed', (request) => {
            const why = request.failure()?.errorText ?? '';
            if (/ERR_ABORTED|ERR_BLOCKED/.test(why)) return;
            // The host only: an address can hold a token.
            dropped.push(`${new URL(request.url()).host} ${why}`);
          });
          target.on('response', (response) => {
            const { pathname } = new URL(response.url());
            if (pathname.startsWith('/api/') && response.status() === 503) {
              dropped.push('our API answered 503');
            }
          });
        },
      };
      await watch.attach(context);
      await use(watch);
      expect(emails, 'a test tried to send an email').toEqual([]);
      if (testInfo.status !== testInfo.expectedStatus && dropped.length > 0) {
        throw new Failed(
          `connection dropped, so the failure above is the network's: ${[...new Set(dropped)].join(', ')}`,
        );
      }
      expect(violations, 'security policy violations and page errors on our pages').toEqual([]);
    },
    { auto: true },
  ],

  accounts: async ({ browserName }, use) => {
    const admin = adminClient();
    const db = await openDb();
    const id = `${process.env[RUN_ID]}${browserName.slice(0, 1)}${randomBytes(3).toString('hex')}`;
    const run = createRun(db, admin, id);
    try {
      await use({
        admin,
        db,
        email: () => run.email(),
        async customer() {
          const password = randomPassword();
          // A new address each try: a dropped answer may still have made the account.
          let email = '';
          await reach('making an account', () => {
            email = run.email();
            return admin.auth.admin.createUser({
              email,
              password,
              email_confirm: true,
              user_metadata: { name: 'Test Person' },
            });
          });
          return { email, password };
        },
      });
    } finally {
      try {
        await reach('removing the accounts', () => run.cleanUp());
      } finally {
        await db.end().catch(() => {});
      }
    }
  },
});

export { expect };

export const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });
export const emailBox = (page: Page) => page.getByLabel('Email', { exact: true });
export const passwordBox = (page: Page) => page.getByLabel('Password', { exact: true });
export const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sign out' });
export const alertWith = (page: Page, text: string) =>
  page.getByRole('alert').filter({ hasText: text });

/** `fill` names the value it was typing when it fails, so its error is replaced. */
export async function fillSecret(box: Locator, value: string) {
  await box.fill(value).catch(() => {
    throw new Failed('A field could not be filled.');
  });
}

/** Opens an email link. A failed `goto` would name the whole address, token included. */
export async function openLink(page: Page, path: string, token: string) {
  await page.goto(`${path}${token}`).catch(() => {
    throw new Failed(`connection dropped, or the ${path} page did not load`);
  });
}

/** Waits for Cloudflare's widget to have given its token, without reading it out. */
export async function captchaReady(page: Page) {
  await page
    .waitForFunction(
      () => !!document.querySelector<HTMLInputElement>('[name="cf-turnstile-response"]')?.value,
      undefined,
      { timeout: 45_000 },
    )
    .catch(() => {
      throw new Failed('connection dropped, or the security check gave no token in 45 seconds');
    });
}

/**
 * Presses a button that asks Supabase, and waits for `done`. Waits out Supabase's limit
 * on sign-ins and link checks (30 in 5 minutes), and names a dropped connection.
 */
export async function submit(
  page: Page,
  done: Locator,
  press: () => Promise<void>,
): Promise<void> {
  const limited = alertWith(page, 'Too many requests were sent.');
  const unavailable = page.getByText('This service is not available right now.');
  for (let attempt = 1; ; attempt += 1) {
    await press();
    await expect(done.or(limited).or(unavailable).first()).toBeVisible({ timeout: 60_000 });
    if (await unavailable.isVisible()) {
      throw new Failed('connection dropped (the app said the service is not available)');
    }
    if (!(await limited.isVisible())) return;
    if (attempt >= 20) throw new Failed("Supabase's request limit did not lift in 5 minutes.");
    await page.waitForTimeout(15_000);
  }
}

/** The Sign in form, filled and sent through the real security check. */
export async function signInForm(page: Page, email: string, password: string, done: Locator) {
  await submit(page, done, async () => {
    await emailBox(page).fill(email);
    await fillSecret(passwordBox(page), password);
    await captchaReady(page);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  });
}

/** True when no session is in either storage. Booleans only: a failure prints nothing. */
export const nothingStored = (page: Page) =>
  page.evaluate(() => {
    const everything = JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]);
    return !everything.includes('access_token') && !everything.includes('refresh_token');
  });
