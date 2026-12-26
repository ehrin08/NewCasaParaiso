import type { Page } from '@playwright/test';
import type { Role } from '../../../shared/api.ts';
import { HOMES, ROLE_HOME } from '../../../shared/roles.ts';
import { expect, heading, person, signIn, test } from './stand-ins.ts';

const LABELS: Record<Role, string> = {
  super_admin: 'Owner',
  admin: 'Administrator',
  receptionist: 'Receptionist',
  therapist: 'Spa specialist',
  customer: 'Customer',
};
const HEADINGS = {
  admin: 'Today at Casa Paraiso',
  reception: 'Reception Today',
  therapist: 'Your day',
  appointments: 'A little time for yourself.',
};
const DATE = 'Wednesday, December 23, 2026';
const LINES = {
  admin: `${DATE}. You are signed in.`,
  reception: `${DATE}. You are signed in.`,
  therapist: `Spa specialist · ${DATE}. You are signed in.`,
  appointments: 'You are signed in.',
};

for (const role of Object.keys(LABELS) as Role[]) {
  test(`AC-40 AC-41 ${role}: own home shows who they are, other homes show 403`, async ({
    page,
  }) => {
    // Already the 23rd in Manila.
    await page.clock.install({ time: new Date('2026-12-22T16:30:00Z') });
    await signIn(page, person(role));
    const own = ROLE_HOME[role];
    const nav = page.getByRole('navigation', { name: 'Main' });
    // The owner and administrators also have "Services" and "Opening hours" (C-14, AC-10).
    const links =
      own === 'appointments'
        ? ['My appointments']
        : own === 'admin'
          ? ['Today', 'Services', 'Opening hours']
          : ['Today'];

    await expect(heading(page, HEADINGS[own])).toBeVisible();
    await expect(page.getByText(LINES[own], { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Nothing to show yet' })).toBeVisible();
    await expect(nav.getByRole('link')).toHaveText(links);
    await expect(nav.getByRole('link', { name: links[0] })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText(`Sample ${role}`)).toBeVisible();
    await expect(page.getByRole('banner').getByText(LABELS[role], { exact: true })).toBeVisible();

    for (const [home, { path, roles }] of Object.entries(HOMES)) {
      if (roles.includes(role)) continue;
      await page.goto(path);
      await expect(heading(page, 'You do not have access to this page.'), home).toBeFocused();
      await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
      await expect(nav.getByRole('link')).toHaveText(links);
    }
    await page.getByRole('link', { name: 'Go to my home page' }).click();
    await expect(heading(page, HEADINGS[own])).toBeVisible();
  });
}

async function expectErrorPage(page: Page, status: number, title: string, action: string) {
  await expect(heading(page, title)).toBeFocused();
  await expect(page.getByText(`Error ${status}`)).toBeVisible();
  await expect(page.getByText(/Reference code: [A-Z0-9-]+/)).toBeVisible();
  await expect(
    page.getByRole('link', { name: action }).or(page.getByRole('button', { name: action })),
  ).toBeVisible();
  await expect(page.getByText(/stack|Error:|supabase|fetch/i)).toHaveCount(0);
}

for (const [status, code, title] of [
  [429, 'rate_limited', 'Too many requests were sent.'],
  [500, 'internal', 'We could not complete that request.'],
  [503, 'unavailable', 'This service is not available right now.'],
] as const) {
  test(`AC-51 the ${status} page, and Try again`, async ({ page, world }) => {
    await signIn(page, person('customer'));
    world.apiFault = { status, code };
    await page.reload();
    await expectErrorPage(page, status, title, 'Try again');
    await expect(page.getByText('Reference code: 7KQ2M9XA')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to my home page' })).toBeVisible();
    world.apiFault = null;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(heading(page, HEADINGS.appointments)).toBeVisible();
  });
}

test('AC-51 AC-52 an unknown address shows 404, signed out and signed in', async ({ page }) => {
  await page.goto('/nothing-here');
  await expectErrorPage(page, 404, 'We could not find that page.', 'Sign in');
  await signIn(page, person('admin'));
  await page.goto('/nothing-here');
  await expectErrorPage(page, 404, 'We could not find that page.', 'Go to my home page');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

test('AC-52 a fault in the app shows the 500 page, not a blank screen', async ({
  page,
  context,
}) => {
  await signIn(page, person('customer'));
  // The top bar asks for the width while drawing; make that throw.
  await context.addInitScript(() => {
    window.matchMedia = () => {
      throw new Error('forced by the test');
    };
  });
  await page.reload();
  await expectErrorPage(page, 500, 'We could not complete that request.', 'Try again');
  await expect(page.getByText('tell the spa what you were doing')).toBeVisible();
});

test('AC-59 pages carry the security headers, with nothing inline', async ({ page }) => {
  const headers = (await page.goto('/sign-in'))!.headers();
  expect(headers['content-security-policy']).toContain("default-src 'none'");
  expect(headers['content-security-policy']).toContain("style-src 'self';");
  expect(headers['content-security-policy']).not.toContain('unsafe');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('SAMEORIGIN');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['strict-transport-security']).toBeUndefined();
  await expect(page.locator('[style]')).toHaveCount(0);
});

test('with scripts off there is a message', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('http://localhost:4173/sign-in');
  await expect(page.locator('.noscript')).toBeVisible();
  await expect(page.locator('.noscript')).toContainText('Turn on JavaScript to use this app.');
  await context.close();
});
