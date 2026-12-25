// The Back cache: a page restored after a full load away must not bring back a live link
// form, or anything the person typed. As back-cache.spec.ts, it is left on here.

import type { Page } from '@playwright/test';
import { againBox, newBox, save } from './email-links.ts';
import {
  captchaReady,
  emailBox,
  expect,
  fillSignIn,
  heading,
  passwordBox,
  person,
  test,
} from './stand-ins.ts';

// About 1 time in 20 Edge does not keep a page in its Back cache, so the test never
// reaches what it checks. A real fault fails every attempt.
test.describe.configure({ retries: 2 });

test.use({ launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] } });

test.beforeEach(async ({ context }) => {
  // Kept in session storage, so that it outlasts a reload of the restored page.
  await context.addInitScript(() =>
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) sessionStorage.setItem('restored', 'yes');
    }),
  );
});

async function leaveAndComeBack(page: Page) {
  await page.goto('about:blank');
  await page.goBack({ waitUntil: 'commit' });
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('restored')).catch(() => null), {
      message: 'Edge restored the page from its Back cache',
    })
    .toBe('yes');
}

test('confirm: Back to a restored page gives no live form', async ({ page, world }) => {
  await page.goto(world.confirmLink('a@casa-test.invalid'));
  await emailBox(page).fill('typed@casa-test.invalid');
  await passwordBox(page).fill('typed-password');
  await leaveAndComeBack(page);
  await expect(heading(page, 'Link not valid')).toBeVisible();
  await expect(passwordBox(page)).toHaveCount(0);
  await expect(emailBox(page)).toHaveValue('');
});

test('reset: Back to a restored page gives no live form or held session', async ({
  page,
  world,
}) => {
  world.authFaults.update = 'offline';
  await page.goto(world.resetLink('customer@casa-test.invalid'));
  await save(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await leaveAndComeBack(page);
  await expect(heading(page, 'Link not valid')).toBeVisible();
  await expect(newBox(page)).toHaveCount(0);
  await expect(againBox(page)).toHaveCount(0);
});

test('Sign in: nothing typed, and no message about it, comes back', async ({ page }) => {
  await page.goto('/sign-in');
  await fillSignIn(page, 'ana@casa-test.invalid', 'wrong-password');
  await expect(page.getByRole('alert')).toBeVisible();
  await passwordBox(page).fill('typed-password');
  await emailBox(page).fill('not-an-email');
  await emailBox(page).blur();
  await expect(emailBox(page)).toHaveAttribute('aria-invalid', 'true');
  await leaveAndComeBack(page);
  await expect(emailBox(page)).toHaveValue('');
  await expect(passwordBox(page)).toHaveValue('');
  await expect(emailBox(page)).not.toHaveAttribute('aria-invalid');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Sign up: nothing typed, and no message about it, comes back', async ({ page, world }) => {
  world.authFaults.signup = 'offline';
  await page.goto('/sign-up');
  const boxes = [
    page.getByLabel('Name', { exact: true }),
    emailBox(page),
    page.getByLabel('Phone (optional)'),
    passwordBox(page),
    page.getByLabel('Confirm password', { exact: true }),
  ];
  const typed = ['Ana Reyes', 'ana@casa-test.invalid', '0917 000 0000', 'long-enough-1', 'long-enough-1'];
  for (const [index, box] of boxes.entries()) await box.fill(typed[index]!);
  await captchaReady(page);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await boxes[4]!.fill('different');
  await boxes[4]!.blur();
  await expect(boxes[4]!).toHaveAttribute('aria-invalid', 'true');
  await leaveAndComeBack(page);
  for (const box of boxes) {
    await expect(box).toHaveValue('');
    await expect(box).not.toHaveAttribute('aria-invalid');
  }
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Forgot password: the email and the answer about it do not come back', async ({ page }) => {
  await page.goto('/forgot-password');
  await emailBox(page).fill('ana@casa-test.invalid');
  await captchaReady(page);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  const sent = page.getByText('If an account exists for that email');
  await expect(sent).toBeVisible();
  await leaveAndComeBack(page);
  await expect(emailBox(page)).toHaveValue('');
  await expect(sent).toHaveCount(0);
});

const ASK = 'Enter your email to send the verification link again.';

test('Check your email: the typed address does not come back', async ({ page }) => {
  await page.goto('/check-email');
  await emailBox(page).fill('ana@casa-test.invalid');
  await captchaReady(page);
  await page.getByRole('button', { name: 'Send it again' }).click();
  await expect(page.getByText('Verification link sent.')).toBeVisible();
  await leaveAndComeBack(page);
  await expect(emailBox(page)).toHaveValue('');
  await expect(page.getByText('Verification link sent.')).toHaveCount(0);
});

test('Check your email: the address shown does not come back', async ({ page, world }) => {
  const account = world.add(person('customer', { status: 'unverified' }));
  await page.goto('/sign-in');
  await fillSignIn(page, account.email);
  await expect(heading(page, 'Check your email')).toBeVisible();
  await expect(page.getByText(account.email)).toBeVisible();
  await leaveAndComeBack(page);
  await expect(page.getByText(ASK)).toBeVisible();
  await expect(page.getByText(account.email)).toHaveCount(0);
  await expect(emailBox(page)).toHaveValue('');
});
