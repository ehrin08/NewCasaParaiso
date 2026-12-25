import type { Page } from '@playwright/test';
import { captchaReady, emailBox, expect, heading, kept, test } from './stand-ins.ts';

const send = (page: Page) => page.getByRole('button', { name: 'Send reset link' });
const again = (page: Page) => page.getByRole('button', { name: 'Send it again' });
const RESET_SENT = 'If an account exists for that email, a password reset link has been sent.';

test('AC-17 Send it again waits 60 seconds before a second email', async ({ page, world }) => {
  await page.clock.install();
  await page.goto('/check-email');
  await expect(heading(page, 'Check your email')).toBeFocused();
  await captchaReady(page);
  await again(page).click();
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter your email.');

  await emailBox(page).fill('anyone@casa-test.invalid');
  await again(page).click();
  const success = page.getByRole('status').filter({ hasText: 'Verification link sent.' });
  await expect(success).toBeFocused();
  await expect(page.getByText(/You can send again in (60|59) seconds\./)).toBeVisible();
  await expect(again(page)).toHaveAttribute('aria-disabled', 'true');
  await again(page).click({ force: true });
  await emailBox(page).press('Enter');
  expect(world.calls('resend')).toHaveLength(1);

  await page.clock.fastForward('01:01');
  await expect(page.getByText('You can send again')).toHaveCount(0);
  await expect(again(page)).not.toHaveAttribute('aria-disabled');
});

test('AC-17 the email limit looks like success', async ({ page, world }) => {
  world.authFaults.resend = { status: 429, code: 'over_email_send_rate_limit' };
  await page.goto('/check-email');
  await captchaReady(page);
  await emailBox(page).fill('anyone@casa-test.invalid');
  await again(page).click();
  await expect(page.getByText('Verification link sent.')).toBeVisible();
});

test('Check your email: a failure keeps the field', async ({ page, world }) => {
  world.authFaults.resend = { status: 429, code: 'over_request_rate_limit' };
  await page.goto('/check-email');
  await captchaReady(page);
  await emailBox(page).fill('anyone@casa-test.invalid');
  await again(page).click();
  await expect(page.getByRole('alert')).toContainText('Too many requests were sent.');
  await expect(emailBox(page)).toHaveValue('anyone@casa-test.invalid');
});

test('AC-28 every email gets the same answer, also at the email limit', async ({ page, world }) => {
  await page.clock.install();
  await page.goto('/forgot-password');
  await expect(heading(page, 'Reset your password')).toBeFocused();
  await expect(page).toHaveTitle('Forgot password | Casa Paraiso Body and Wellness Spa');
  for (const [email, fault] of [
    ['customer@casa-test.invalid', undefined],
    ['nobody@casa-test.invalid', undefined],
    ['customer@casa-test.invalid', { status: 429, code: 'over_email_send_rate_limit' }],
  ] as const) {
    world.authFaults.recover = fault;
    await emailBox(page).fill(email);
    await captchaReady(page);
    await send(page).click();
    await expect(page.getByRole('status').filter({ hasText: RESET_SENT })).toBeFocused();
    await expect(emailBox(page)).toHaveValue(email);
    await expect(page.getByText(/You can send again in \d+ seconds\./)).toBeVisible();
    await page.clock.fastForward('01:01');
    await expect(send(page)).not.toHaveAttribute('aria-disabled');
  }
  const sent = world.calls('recover');
  expect(sent).toHaveLength(3);
  expect(JSON.stringify(sent[0]!.body.gotrue_meta_security)).toContain('token-');
});

test('Forgot password: a failure says so and keeps the email', async ({ page, world }) => {
  world.authFaults.recover = 'offline';
  await page.goto('/forgot-password');
  await emailBox(page).fill('ana@casa-test.invalid');
  await captchaReady(page);
  await send(page).click();
  await expect(page.getByRole('alert')).toContainText('This service is not available right now.');
  await expect(emailBox(page)).toHaveValue('ana@casa-test.invalid');
});

test('the typed email carries over to Forgot password without being stored', async ({ page }) => {
  await page.goto('/sign-in');
  await emailBox(page).fill('ana@casa-test.invalid');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(emailBox(page)).toHaveValue('ana@casa-test.invalid');
  expect(await kept(page)).not.toContain('ana@');
});
