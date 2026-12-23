import type { Page } from '@playwright/test';
import { APP_OFF, APP_ON } from './env.ts';
import {
  captchaReady,
  emailBox,
  expect,
  expectNoSession,
  googleButton,
  heading,
  passwordBox,
  PASSWORD,
  person,
  signInButton,
  test,
} from './stand-ins.ts';

const FAILED = 'Google sign-in could not be completed. Please try again.';

/** From the button to the stand-in Google page, and choose the account. */
async function continueWithGoogle(page: Page, from = '/sign-in') {
  await page.goto(from);
  await googleButton(page).click();
  await page.getByRole('link', { name: 'Use this account' }).click();
}

async function expectSignInAlert(page: Page, text: string) {
  await page.waitForURL(`${APP_ON}/sign-in`);
  const alert = page.getByRole('alert').filter({ hasText: text });
  await expect(alert).toBeFocused();
  await expect(page.getByText('SECRET-PROVIDER-TEXT')).toHaveCount(0);
  await expectNoSession(page);
}

for (const address of ['/sign-in', '/sign-up']) {
  test(`G-1 ${address} has the button above the form, with "or" between`, async ({ page }) => {
    await page.goto(address);
    const or = page.getByText('or', { exact: true });
    await expect(or).toBeVisible();
    const top = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!.y;
    expect(await top(googleButton(page))).toBeLessThan(await top(or));
    expect(await top(or)).toBeLessThan(await top(emailBox(page)));
    await expect(googleButton(page)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(page.locator('form').getByRole('button', { name: /Google/ })).toHaveCount(0);
  });

  test(`G-2 ${address} has neither when the setting is not "on"`, async ({ page }) => {
    await page.goto(APP_OFF + address);
    await expect(emailBox(page)).toBeVisible();
    await expect(googleButton(page)).toHaveCount(0);
    await expect(page.getByText('or', { exact: true })).toHaveCount(0);
  });
}

test('G-2 with the setting off, /google-callback counts as opened directly', async ({
  page,
  world,
}) => {
  await page.goto(`${APP_OFF}/google-callback?code=anything`);
  await page.waitForURL(`${APP_OFF}/sign-in`);
  await expect(page.getByRole('alert')).toContainText(FAILED);
  expect(world.authCalls).toEqual([]);
});

test('G-3 the button asks Google to choose an account and to return here', async ({
  page,
  world,
}) => {
  await page.goto('/sign-up');
  await googleButton(page).click();
  await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();
  const [sent] = world.authorizeUrls;
  expect(sent!.searchParams.get('provider')).toBe('google');
  expect(sent!.searchParams.get('redirect_to')).toBe(`${APP_ON}/google-callback`);
  expect(sent!.searchParams.get('prompt')).toBe('select_account');
  expect(world.authCalls).toEqual([]);
});

test('a Google sign-in reaches the home page, with the code gone from the address', async ({
  page,
  world,
}) => {
  await continueWithGoogle(page);
  await page.waitForURL(`${APP_ON}/my-appointments`);
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  expect(world.calls('pkce')).toHaveLength(1);

  // The Back button does not sign in again or show an error.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  expect(world.calls('pkce')).toHaveLength(1);
});

test('a staff account reaches its own home page', async ({ page, world }) => {
  world.googleEmail = person('therapist').email;
  await continueWithGoogle(page);
  await page.waitForURL(`${APP_ON}/therapist`);
});

test('G-10 a switched-off account is refused and nothing is kept', async ({ page, world }) => {
  world.add(person('customer', { status: 'inactive' }));
  await continueWithGoogle(page);
  await expectSignInAlert(page, 'This account is inactive. Please contact an administrator.');
  await page.reload();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.goto('/my-appointments');
  await expect(heading(page, 'Please sign in.')).toBeVisible();
});

test('G-11 cancelling at Google says so, with no technical text', async ({ page, world }) => {
  await page.goto('/sign-in');
  await googleButton(page).click();
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expectSignInAlert(page, FAILED);
  expect(world.authCalls).toEqual([]);
  // The next Tab reaches the button, and a new submit removes the alert.
  await page.keyboard.press('Tab');
  await expect(googleButton(page)).toBeFocused();
  await signInButton(page).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('G-12 opening /google-callback while signed out', async ({ page, world }) => {
  await page.goto('/google-callback');
  await expectSignInAlert(page, FAILED);
  expect(world.authCalls).toEqual([]);
});

test('opening /google-callback while signed in goes home', async ({ page, world }) => {
  await continueWithGoogle(page);
  await page.waitForURL(`${APP_ON}/my-appointments`);
  await page.goto('/google-callback');
  await page.waitForURL(`${APP_ON}/my-appointments`);
  expect(world.calls('pkce')).toHaveLength(1);
});

test('a used code makes no new session', async ({ page, world }) => {
  await continueWithGoogle(page);
  await page.waitForURL(`${APP_ON}/my-appointments`);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(`${APP_ON}/sign-in`);
  // The same code again, with a verifier so that the server is asked.
  await page.evaluate(() => sessionStorage.setItem('casa.auth.google-code-verifier', '"again"'));
  await page.goto('/google-callback?code=code-1');
  await expectSignInAlert(page, FAILED);
  expect(world.calls('pkce')).toHaveLength(2);
});

test('a return without the verifier, as in another browser, is refused', async ({
  page,
  world,
}) => {
  await page.goto('/google-callback?code=stolen');
  await expectSignInAlert(page, FAILED);
  expect(world.calls('pkce')).toEqual([]);
});

test('a late return to the root address with an error is worded the same', async ({ page }) => {
  await page.goto('/?error=server_error&error_description=SECRET-PROVIDER-TEXT');
  await expectSignInAlert(page, FAILED);
});

for (const [name, fault, text] of [
  ['the network down', 'offline', 'This service is not available right now.'],
  ['the request limit', { status: 429, code: 'over_request_rate_limit' }, 'Too many requests were sent.'],
  ['an unexpected error', { status: 500, code: 'x' }, 'We could not complete that request.'],
] as const) {
  test(`on the way back, ${name}`, async ({ page, world }) => {
    world.authFaults.pkce = fault;
    await continueWithGoogle(page);
    await expectSignInAlert(page, text);
  });
}

test('if our API is down on the way back, no session is kept', async ({ page, world }) => {
  world.apiFault = { status: 503, code: 'unavailable' };
  await continueWithGoogle(page);
  await expectSignInAlert(page, 'This service is not available right now.');
});

test('unverified and no-profile results go where a password sign-in would', async ({
  page,
  world,
}) => {
  world.add(person('customer', { status: 'unverified' }));
  await continueWithGoogle(page);
  await expect(heading(page, 'Check your email')).toBeVisible();
  await expectNoSession(page);

  world.add(person('customer', { status: 'no_profile' }));
  await continueWithGoogle(page);
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
  await expectNoSession(page);
});

test('a slow answer changes the words and is still waited for', async ({ page, world }) => {
  await page.clock.install();
  await page.goto('/sign-in');
  await googleButton(page).click();
  const release = world.hold();
  await page.getByRole('link', { name: 'Use this account' }).click();
  await expect(heading(page, 'Signing you in')).toBeFocused();
  await expect(page).toHaveTitle('Signing you in | Casa Paraiso Body and Wellness Spa');
  await expect(page.getByText('Please wait a moment.')).toBeVisible();
  await expect(page.getByText('Need help?')).toHaveCount(0);
  await expect(googleButton(page)).toHaveCount(0);
  await expect.poll(() => world.calls('pkce').length).toBe(1);

  await page.clock.runFor(8_000);
  await expect(page.getByText('This is taking longer than usual.')).toBeVisible();
  await page.clock.runFor(5_000);
  await expect(heading(page, 'Signing you in')).toBeVisible();
  release();
  await page.waitForURL(`${APP_ON}/my-appointments`);
});

test('the button shows that it is opening, and holds the form back', async ({ page, world }) => {
  world.google = 'stay';
  await page.clock.install();
  await page.goto('/sign-in');
  await emailBox(page).fill('customer@casa-test.invalid');
  await passwordBox(page).fill(PASSWORD);
  await captchaReady(page);
  await googleButton(page).click();
  const opening = page.getByRole('button', { name: 'Opening Google...' });
  await expect(opening).toBeFocused();
  await expect(opening).toHaveAttribute('aria-disabled', 'true');
  await expect(signInButton(page)).toHaveAttribute('aria-disabled', 'true');
  await signInButton(page).click({ force: true });
  await passwordBox(page).press('Enter');
  await opening.click({ force: true });
  await expect.poll(() => world.authorizeUrls.length).toBe(1);
  expect(world.authCalls).toEqual([]);

  // Still here after 10 seconds.
  await page.clock.runFor(10_000);
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('This service is not available right now.');
  await expect(alert).toBeFocused();
  await expect(googleButton(page)).not.toHaveAttribute('aria-disabled');
  await expect(signInButton(page)).not.toHaveAttribute('aria-disabled');
});

test('a restored page has both buttons back, with no alert', async ({ page, world }) => {
  world.google = 'stay';
  await page.goto('/sign-up');
  await googleButton(page).click();
  await expect(page.getByRole('button', { name: 'Opening Google...' })).toBeVisible();
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await expect(googleButton(page)).not.toHaveAttribute('aria-disabled');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Back from Google without choosing leaves the button usable', async ({ page, world }) => {
  await page.goto('/sign-in');
  await googleButton(page).click();
  await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();
  await page.goBack();
  await googleButton(page).click();
  await expect.poll(() => world.authorizeUrls.length).toBe(2);
});

test('offline, the app does not leave', async ({ page, context, world }) => {
  await page.goto('/sign-in');
  await expect(googleButton(page)).toBeVisible();
  await context.setOffline(true);
  await googleButton(page).click();
  await expect(page.getByRole('alert')).toContainText('This service is not available right now.');
  expect(world.authorizeUrls).toEqual([]);
});

test('G-14 a Google session is signed out after 120 minutes without activity', async ({ page }) => {
  await page.clock.install();
  await continueWithGoogle(page);
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.clock.fastForward('02:00:30');
  await expect(
    page.getByText('You were signed out after 120 minutes without activity. Please sign in again.'),
  ).toBeVisible();
  await expectNoSession(page);
});
