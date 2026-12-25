// Back after a page was left by a full load. Playwright switches the browser's Back cache
// off by default; here it is left on.
//
// Edge does not restore a signed-in page if another signed-in document has loaded since:
// the sign-in library announces the session on a BroadcastChannel, which drops the cached
// page. The "restored" tests therefore change the session from a tab that was already open,
// which announces nothing, and check that the old page really came back with its memory.

import type { BrowserContext, Page } from '@playwright/test';
import {
  emailBox,
  expect,
  fillSignIn,
  googleButton,
  heading,
  passwordBox,
  person,
  signIn,
  test,
  type World,
} from './stand-ins.ts';

test.use({ launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] } });

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() =>
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) document.documentElement.dataset.restored = 'yes';
    }),
  );
});

async function goBackRestored(page: Page) {
  // A restored page fires no load event.
  await page.goBack({ waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveAttribute('data-restored', 'yes');
}

/** The customer's 403 page, with their name, and then "Go to my home page" (a full load). */
async function openNamedPageAndGoHome(page: Page, world: World) {
  await signIn(page, world.add(person('customer', { name: 'Ana Reyes' })));
  await page.goto('/admin');
  await expect(page.getByText('Ana Reyes')).toBeVisible();
  await page.getByRole('link', { name: 'Go to my home page' }).click();
  await page.waitForURL('**/my-appointments');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

test('AC-23 Back after signing out shows nothing of the person', async ({ page, world }) => {
  await openNamedPageAndGoHome(page, world);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Ana Reyes')).toHaveCount(0);
});

test('AC-23 Back after someone else signed in shows only them', async ({ page, world }) => {
  const next = world.add(person('receptionist', { name: 'Ben Cruz' }));
  await openNamedPageAndGoHome(page, world);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await fillSignIn(page, next.email);
  await page.waitForURL('**/reception');
  await page.goBack();
  await expect(page.getByText('Ben Cruz')).toBeVisible();
  await expect(page.getByText('Ana Reyes')).toHaveCount(0);
});

/** Leaves the named page in the Back cache, with a second tab already open. */
async function cacheNamedPage(page: Page, context: BrowserContext, world: World) {
  await signIn(page, world.add(person('customer', { name: 'Ana Reyes' })));
  const other = await context.newPage();
  await other.goto('/my-appointments');
  await expect(other.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByText('Ana Reyes')).toBeVisible();
  await page.goto('about:blank');
  return other;
}

test('AC-23 a restored page, after signing out in another tab, shows nothing', async ({
  page,
  context,
  world,
}) => {
  const other = await cacheNamedPage(page, context, world);
  await other.getByRole('button', { name: 'Sign out' }).click();
  await expect(heading(other, 'Welcome to Casa Paraiso')).toBeVisible();

  await goBackRestored(page);
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await expect(page.getByText('Ana Reyes')).toHaveCount(0);
});

test('a restored page, with someone else now signed in, shows only them', async ({
  page,
  context,
  world,
}) => {
  const next = world.add(person('receptionist', { name: 'Ben Cruz' }));
  const other = await cacheNamedPage(page, context, world);
  await other.evaluate(
    (session) => localStorage.setItem('casa.auth', session),
    JSON.stringify(world.session(next.email)),
  );

  await goBackRestored(page);
  await expect(page.getByText('Ben Cruz')).toBeVisible();
  await expect(page.getByText('Ana Reyes')).toHaveCount(0);
});

test('a typed password does not come back with Back from Google', async ({ page }) => {
  await page.goto('/sign-up');
  const confirm = page.getByLabel('Confirm password', { exact: true });
  await emailBox(page).fill('ana@casa-test.invalid');
  await passwordBox(page).fill('long-enough-1');
  await confirm.fill('long-enough-1');
  await googleButton(page).click();
  await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();

  await goBackRestored(page);
  await expect(emailBox(page)).toHaveValue('');
  await expect(passwordBox(page)).toHaveValue('');
  await expect(confirm).toHaveValue('');
});

test("Back from Google beside another person's session: the screen, no alert", async ({
  page,
  world,
}) => {
  await signIn(page, world.add(person('receptionist', { name: 'Ben Cruz' })));
  await page.goto('/confirm-email');
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await googleButton(page).click();
  await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();

  await goBackRestored(page);
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await expect(page.getByText('Ben Cruz')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(googleButton(page)).not.toHaveAttribute('aria-disabled');
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('casa.stayBeside')))
    .toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('casa.auth'))).toContain('receptionist@');
});
