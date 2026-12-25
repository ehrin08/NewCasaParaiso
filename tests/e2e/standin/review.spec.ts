// Cases found in code and security review.

import type { Page } from '@playwright/test';
import {
  captchaReady,
  emailBox,
  expect,
  fillSignIn,
  googleButton,
  heading,
  passwordBox,
  PASSWORD,
  person,
  signIn,
  signInButton,
  test,
  type World,
} from './stand-ins.ts';

test('another person’s session in another tab replaces the name shown', async ({
  page,
  context,
  world,
}) => {
  await signIn(page, world.add(person('customer', { name: 'Ana Reyes' })));
  const next = world.add(person('receptionist', { name: 'Ben Cruz' }));
  const other = await context.newPage();
  await other.goto('/x');
  await other.evaluate(
    (session) => localStorage.setItem('casa.auth', session),
    JSON.stringify(world.session(next.email)),
  );
  // Ben may not open Ana's page.
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
  await expect(page.getByText('Ben Cruz')).toBeVisible();
  await expect(page.getByText('Ana Reyes')).toHaveCount(0);
});

for (const [address, extra] of [
  ['/sign-in', []],
  ['/sign-up', ['Confirm password']],
] as const) {
  test(`pressing Google on ${address} clears the passwords only`, async ({ page, world }) => {
    world.google = 'stay';
    await page.goto(address);
    await emailBox(page).fill('ana@casa-test.invalid');
    await passwordBox(page).fill('long-enough-1');
    for (const label of extra) await page.getByLabel(label, { exact: true }).fill('long-enough-1');
    await googleButton(page).click();
    await expect(page.getByRole('button', { name: 'Opening Google...' })).toBeVisible();
    await expect(passwordBox(page)).toHaveValue('');
    for (const label of extra) await expect(page.getByLabel(label, { exact: true })).toHaveValue('');
    await expect(emailBox(page)).toHaveValue('ana@casa-test.invalid');
  });
}

test('the message under the security check is announced and describes it', async ({
  page,
  world,
}) => {
  world.captcha = 'manual';
  await page.goto('/sign-in');
  await captchaReady(page);
  const group = page.getByRole('group', { name: 'Security check' });
  const id = await group.getAttribute('aria-describedby');
  // On the page before there is anything to say, so that a change is announced.
  const status = page.locator(`[id="${id}"]`);
  await expect(status).toHaveRole('status');
  await expect(status).toHaveText('');
  await emailBox(page).fill('customer@casa-test.invalid');
  await passwordBox(page).fill(PASSWORD);
  await signInButton(page).click();
  await expect(status).toContainText('Complete the security check, then submit again.');
  await expect(group).toHaveAccessibleDescription('Complete the security check, then submit again.');
});

test('Try again on the security check moves focus to it', async ({ page, world }) => {
  world.captcha = 'blocked';
  await page.goto('/sign-in');
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  world.captcha = 'auto';
  await retry.click();
  await expect(page.getByRole('group', { name: 'Security check' })).toBeFocused();
});

test('an unverified session found on Check your email shows that address', async ({
  page,
  world,
}) => {
  await signIn(page, person('customer'));
  world.add(person('customer', { status: 'unverified' }));
  await page.goto('/check-email');
  await expect(
    page.getByText('Your email is not verified yet. Open the link we sent to customer@'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
});

test('Forgot password from Check your email carries that screen’s address, or none', async ({
  page,
}) => {
  await page.goto('/sign-in');
  await emailBox(page).fill('someone-else@casa-test.invalid');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Ana Reyes');
  await emailBox(page).fill('ana@casa-test.invalid');
  await passwordBox(page).fill('long-enough-1');
  await page.getByLabel('Confirm password', { exact: true }).fill('long-enough-1');
  await captchaReady(page);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('link', { name: 'Forgot password', exact: true }).click();
  await expect(emailBox(page)).toHaveValue('ana@casa-test.invalid');
});

/** Sends a form, leaves the screen before the answer, then lets the answer arrive. */
async function answerAfterLeaving(page: Page, world: World, send: () => Promise<void>, to: string) {
  const release = world.hold();
  await send();
  await expect.poll(() => world.authCalls.length).toBe(1);
  await page.getByRole('link', { name: to }).click();
  const answered = page.waitForResponse('**/auth/v1/**');
  release();
  await answered;
  // Nothing should happen, so there is nothing to wait for but time.
  await page.waitForTimeout(500);
}

test('a late unverified sign-in does not move a person who has left', async ({ page, world }) => {
  world.add(person('customer', { status: 'unverified' }));
  await page.goto('/sign-in');
  await answerAfterLeaving(
    page,
    world,
    () => fillSignIn(page, 'customer@casa-test.invalid'),
    'Create an account',
  );
  await expect(heading(page, 'Create your spa account')).toBeVisible();
});

test('a late sign-up does not move a person who has left', async ({ page, world }) => {
  await page.goto('/sign-up');
  await answerAfterLeaving(
    page,
    world,
    async () => {
      await page.getByLabel('Name', { exact: true }).fill('Ana Reyes');
      await emailBox(page).fill('ana@casa-test.invalid');
      await passwordBox(page).fill('long-enough-1');
      await page.getByLabel('Confirm password', { exact: true }).fill('long-enough-1');
      await captchaReady(page);
      await page.getByRole('button', { name: 'Create account' }).click();
    },
    'Sign in',
  );
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
});

test('a late successful sign-in still counts after leaving the form', async ({ page, world }) => {
  await page.goto('/sign-in');
  const release = world.hold();
  await fillSignIn(page, 'customer@casa-test.invalid');
  await page.getByRole('link', { name: 'Create an account' }).click();
  release();
  await page.waitForURL('**/my-appointments');
});

test('AC-44 AC-45 nothing flashes while the server says who is signed in', async ({
  page,
  world,
}) => {
  await signIn(page, world.add(person('customer', { name: 'Ana Reyes' })));
  for (const address of ['/sign-in', '/my-appointments']) {
    const release = world.holdApi();
    const asked = world.apiCalls.length;
    await page.goto(address);
    await expect.poll(() => world.apiCalls.length).toBeGreaterThan(asked);
    await expect(page.getByText('Loading', { exact: true })).toBeVisible();
    await expect(page.getByText('Casa Paraiso Body and Wellness Spa')).toBeVisible();
    await expect(page.getByRole('heading')).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(googleButton(page)).toHaveCount(0);
    await expect(page.getByText('Ana Reyes')).toHaveCount(0);
    release();
    await page.waitForURL('**/my-appointments');
    await expect(page.getByText('Ana Reyes')).toBeVisible();
  }
});
