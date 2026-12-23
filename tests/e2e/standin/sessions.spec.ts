import type { Page } from '@playwright/test';
import {
  expect,
  expectNoSession,
  heading,
  person,
  signIn,
  test,
} from './stand-ins.ts';

const IDLE = 'You were signed out after 120 minutes without activity. Please sign in again.';
const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out' });

test('AC-23 after signing out, a typed address shows nothing', async ({ page }) => {
  await signIn(page, person('customer'));
  await signOut(page).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await expectNoSession(page);
  await page.goto('/my-appointments');
  await expect(heading(page, 'Please sign in.')).toBeVisible();
});

test('AC-33 G-14 120 minutes without activity signs out, and the notice shows once', async ({
  page,
}) => {
  await page.clock.install();
  await signIn(page, person('admin'));
  await page.clock.fastForward('02:00:30');
  const notice = page.getByRole('status').filter({ hasText: IDLE });
  await expect(notice).toBeFocused();
  await expectNoSession(page);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await expect(page.getByText(IDLE)).toHaveCount(0);
});

test('AC-34 activity restarts the count', async ({ page }) => {
  await page.clock.install();
  await signIn(page, person('customer'));
  for (let turn = 0; turn < 3; turn++) {
    await page.clock.fastForward('01:40:00');
    await page.keyboard.press('Shift');
  }
  await page.clock.fastForward('00:10:00');
  await expect(signOut(page)).toBeVisible();
});

test('AC-35 activity in one tab keeps an idle tab signed in', async ({ page, context }) => {
  await context.clock.install();
  await signIn(page, person('customer'));
  const other = await context.newPage();
  await other.goto('/my-appointments');
  await expect(signOut(other)).toBeVisible();
  for (let turn = 0; turn < 3; turn++) {
    await context.clock.fastForward('01:40:00');
    await other.keyboard.press('Shift');
  }
  await expect(signOut(page)).toBeVisible();
  await expect(signOut(other)).toBeVisible();
});

test('AC-36 signing out in one tab signs out the other', async ({ page, context }) => {
  await signIn(page, person('customer'));
  const other = await context.newPage();
  await other.goto('/my-appointments');
  await expect(signOut(other)).toBeVisible();
  await signOut(page).click();
  await expect(heading(other, 'Welcome to Casa Paraiso')).toBeVisible();
  await expect(other.getByText('Sample customer')).toHaveCount(0);
});

test('AC-37 reopened after more than 120 minutes, no home content shows', async ({
  page,
  world,
}) => {
  await signIn(page, person('customer'));
  await page.goto('about:blank');
  const asked = world.apiCalls.length;
  await page.context().addInitScript(() => {
    if (localStorage.getItem('casa.auth')) {
      localStorage.setItem('casa.lastActivity', String(Date.now() - 121 * 60_000));
    }
  });
  await page.goto('/my-appointments');
  await expect(page.getByText(IDLE)).toBeVisible();
  expect(world.apiCalls).toHaveLength(asked);
  await expectNoSession(page);
});

test('AC-38 a switched-off account is signed out at its next page change', async ({
  page,
  world,
}) => {
  await signIn(page, person('customer'));
  world.add(person('customer', { status: 'inactive' }));
  await page.getByRole('link', { name: 'My appointments' }).click();
  await expect(page.getByRole('alert')).toContainText('This account is inactive.');
  await expectNoSession(page);
});

test('AC-43 a signed-out visitor sees 401 with a way to sign in, then their home', async ({
  page,
}) => {
  for (const address of ['/admin', '/reception', '/therapist', '/my-appointments']) {
    await page.goto(address);
    await expect(heading(page, 'Please sign in.')).toBeFocused();
    await expect(page.getByText('Error 401')).toBeVisible();
    await expect(page.getByText(/Reference code: B-/)).toBeVisible();
  }
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
});

test('AC-45 changing what the browser keeps opens no other page', async ({ page }) => {
  await signIn(page, person('customer'));
  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('casa.auth')!);
    session.user.role = 'super_admin';
    session.user.user_metadata = { role: 'admin' };
    localStorage.setItem('casa.auth', JSON.stringify(session));
    localStorage.setItem('role', 'admin');
  });
  await page.goto('/admin');
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
});

test('a session the server calls unverified goes to Check your email with the address', async ({
  page,
  world,
}) => {
  await signIn(page, person('customer'));
  world.add(person('customer', { status: 'unverified' }));
  await page.reload();
  await expect(heading(page, 'Check your email')).toBeVisible();
  await expect(page.getByText('link we sent to customer@casa-test.invalid')).toBeVisible();
  await expectNoSession(page);
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
});

test('a session the server no longer accepts ends with a notice', async ({ page, world }) => {
  await signIn(page, person('customer'));
  world.apiFault = { status: 401, code: 'unauthenticated' };
  await page.reload();
  await expect(page.getByText('Your session has ended. Please sign in again.')).toBeVisible();
  await expectNoSession(page);
});

test('if the network fails while opening a home page, the person stays signed in', async ({
  page,
  world,
}) => {
  await signIn(page, person('customer'));
  world.apiFault = 'offline';
  await page.reload();
  await expect(heading(page, 'This service is not available right now.')).toBeVisible();
  world.apiFault = null;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(signOut(page)).toBeVisible();
});
