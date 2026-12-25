// "Continue with Google" from a signed-out screen that is showing beside another person's
// session (decision 0003, section 15). The page is left by a full load, so what kept the
// screen signed out has to come back with it. The browser's Back cache is off here; the
// restored page is tried in back-cache.spec.ts.

import type { BrowserContext, Page } from '@playwright/test';
import { APP_ON } from './env.ts';
import {
  expect,
  fillSignIn,
  googleButton,
  heading,
  person,
  signIn,
  test,
  type World,
} from './stand-ins.ts';

const FAILED = 'Google sign-in could not be completed. Please try again.';
const WELCOME = 'Welcome to Casa Paraiso';
const SIGN_UP = 'Create your spa account';
const BEN = 'receptionist@casa-test.invalid';

const stored = (page: Page) => page.evaluate(() => localStorage.getItem('casa.auth'));
const marker = (page: Page) => page.evaluate(() => sessionStorage.getItem('casa.stayBeside'));
const googlePage = (page: Page) => page.getByRole('heading', { name: 'Choose an account' });
const cancel = (page: Page) => page.getByRole('link', { name: 'Cancel' }).click();

/** Ben is signed in here. Ana comes from an email link to Sign in. */
async function anaBesideBen(page: Page, world: World) {
  await signIn(page, world.add(person('receptionist', { name: 'Ben Cruz' })));
  await page.goto('/confirm-email');
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await expect(heading(page, WELCOME)).toBeVisible();
}

async function anaAtGoogle(page: Page, world: World) {
  await anaBesideBen(page, world);
  await googleButton(page).click();
  await expect(googlePage(page)).toBeVisible();
}

async function expectAnasScreen(page: Page, name: string) {
  await expect(heading(page, name)).toBeVisible();
  await expect(page.getByText('Ben Cruz')).toHaveCount(0);
  expect(await stored(page)).toContain(BEN);
  await expect.poll(() => marker(page)).toBeNull();
}

async function expectBensHome(page: Page) {
  await page.waitForURL(`${APP_ON}/reception`);
  await expect(page.getByText('Ben Cruz')).toBeVisible();
}

/** Changes the stored session from another tab, without leaving Google's page. */
async function inAnotherTab(context: BrowserContext, session: string | null) {
  const other = await context.newPage();
  await other.goto('/confirm-email');
  await other.evaluate((value) => {
    if (value === null) localStorage.removeItem('casa.auth');
    else localStorage.setItem('casa.auth', value);
  }, session);
  await other.close();
}

test('only the user id is kept while Google is opened', async ({ page, world }) => {
  await anaBesideBen(page, world);
  world.google = 'stay';
  await googleButton(page).click();
  await expect.poll(() => marker(page)).toBe(`id-${BEN}`);
});

test('cancelling stays on Sign in, signed out, and only until a reload', async ({
  page,
  world,
}) => {
  await anaAtGoogle(page, world);
  await cancel(page);
  await expect(page.getByRole('alert').filter({ hasText: FAILED })).toBeFocused();
  await expectAnasScreen(page, WELCOME);
  await page.reload();
  await expectBensHome(page);
});

test('a failure on the way back stays on Sign in', async ({ page, world }) => {
  world.authFaults.pkce = { status: 400, code: 'bad_code_verifier' };
  await anaAtGoogle(page, world);
  await page.getByRole('link', { name: 'Use this account' }).click();
  await expect(page.getByRole('alert')).toContainText(FAILED);
  await expectAnasScreen(page, WELCOME);
});

test('cancelling a second time still stays', async ({ page, world }) => {
  await anaAtGoogle(page, world);
  await cancel(page);
  await expectAnasScreen(page, WELCOME);
  await googleButton(page).click();
  await cancel(page);
  await expect(page.getByRole('alert')).toContainText(FAILED);
  await expectAnasScreen(page, WELCOME);
});

for (const screen of [WELCOME, SIGN_UP]) {
  test(`Back from Google returns to "${screen}", with no alert`, async ({ page, world }) => {
    await anaBesideBen(page, world);
    if (screen === SIGN_UP) await page.getByRole('link', { name: 'Create an account' }).click();
    await expect(heading(page, screen)).toBeVisible();
    await googleButton(page).click();
    await expect(googlePage(page)).toBeVisible();
    await page.goBack();
    await expectAnasScreen(page, screen);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.reload();
    await expectBensHome(page);
  });
}

test('a successful Google sign-in replaces the person', async ({ page, world }) => {
  await anaAtGoogle(page, world);
  await page.getByRole('link', { name: 'Use this account' }).click();
  await page.waitForURL(`${APP_ON}/my-appointments`);
  expect(await stored(page)).toContain('customer@casa-test.invalid');
  expect(await marker(page)).toBeNull();
  await page.goto('/sign-in');
  await page.waitForURL(`${APP_ON}/my-appointments`);
});

for (const way of ['cancelling', 'Back'] as const) {
  test(`someone else signed in meanwhile: ${way} goes to their home`, async ({
    page,
    context,
    world,
  }) => {
    const next = world.add(person('therapist', { name: 'Carla Diaz' }));
    await anaAtGoogle(page, world);
    await inAnotherTab(context, JSON.stringify(world.session(next.email)));
    if (way === 'Back') await page.goBack();
    else await cancel(page);
    await page.waitForURL(`${APP_ON}/therapist`);
    await expect(page.getByText('Carla Diaz')).toBeVisible();
    expect(await marker(page)).toBeNull();
  });
}

test('they signed out meanwhile: cancelling ends on Sign in', async ({ page, context, world }) => {
  await anaAtGoogle(page, world);
  await inAnotherTab(context, null);
  await cancel(page);
  await expect(page.getByRole('alert')).toContainText(FAILED);
  await expect(heading(page, WELCOME)).toBeVisible();
  expect(await stored(page)).toBeNull();
  expect(await marker(page)).toBeNull();
});

test('AC-44 after a cancel, opening /google-callback directly goes home', async ({
  page,
  world,
}) => {
  await anaAtGoogle(page, world);
  await cancel(page);
  await expectAnasScreen(page, WELCOME);
  await page.goto('/google-callback');
  await expectBensHome(page);
});

test('AC-44 leaving Google by typing the address goes home, and nothing is left', async ({
  page,
  world,
}) => {
  await anaAtGoogle(page, world);
  await page.goto('/sign-in');
  await expectBensHome(page);
  expect(await marker(page)).toBeNull();
  await page.goto('/google-callback');
  await expectBensHome(page);
});

test('AC-44 the flag comes back once: after they sign in, Back goes home', async ({
  page,
  world,
}) => {
  await anaAtGoogle(page, world);
  await page.goBack();
  await expectAnasScreen(page, WELCOME);
  // Ana leaves. Ben moves about the signed-out screens, then signs in as himself.
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(heading(page, 'Reset your password')).toBeVisible();
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  // Forgot password has an Email box too, so wait before typing.
  await expect(heading(page, WELCOME)).toBeVisible();
  await fillSignIn(page, BEN);
  await expectBensHome(page);
  await page.goBack();
  await expectBensHome(page);
});
