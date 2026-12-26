// The signed-out screens reached from an email link, while someone else is signed in here:
// they stay signed-out screens until someone signs in. And late answers on the link screens.

import type { Page } from '@playwright/test';
import {
  confirmButton,
  fillConfirm,
  INACTIVE,
  openInSameTab,
  save,
  newBox,
} from './email-links.ts';
import {
  captchaReady,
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

const CUSTOMER = 'customer@casa-test.invalid';
const WELCOME = 'Welcome to Casa Paraiso';
const benSignsIn = (page: Page, world: World) =>
  signIn(page, world.add(person('receptionist', { name: 'Ben Cruz' })));
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('casa.auth'));
const unverified = (world: World) =>
  world.add(person('customer', { email: 'new@casa-test.invalid', status: 'unverified' }));

/** The screen shows, nothing of Ben does, and his session is untouched. */
async function expectGuestScreen(page: Page, name: string) {
  await expect(heading(page, name)).toBeVisible();
  await expect(page.getByText('Ben Cruz')).toHaveCount(0);
  expect(await stored(page)).toContain('receptionist@casa-test.invalid');
}
async function expectBensHome(page: Page) {
  await page.waitForURL('**/reception');
  await expect(page.getByText('Ben Cruz')).toBeVisible();
}

const LINKS: {
  name: string;
  open: (page: Page, world: World) => Promise<void>;
  link: string;
  to: string;
}[] = [
  {
    name: 'Forgot password, after wrong details on confirm',
    open: async (page, world) => {
      await page.goto(world.confirmLink(CUSTOMER));
      await fillConfirm(page, CUSTOMER, 'wrong-password');
    },
    link: 'Forgot password',
    to: 'Reset your password',
  },
  {
    name: 'Already verified on confirm',
    open: async (page, world) => {
      await page.goto(world.confirmLink(CUSTOMER));
    },
    link: 'Already verified? Sign in.',
    to: WELCOME,
  },
  {
    name: 'Sign in on a confirm link that is not valid',
    open: async (page) => {
      await page.goto('/confirm-email');
    },
    link: 'Sign in',
    to: WELCOME,
  },
  {
    name: 'Sign in on a reset link that is not valid',
    open: async (page) => {
      await page.goto('/reset-password');
    },
    link: 'Sign in',
    to: WELCOME,
  },
  {
    name: 'Request a new link on reset',
    open: async (page) => {
      await page.goto('/reset-password');
    },
    link: 'Request a new link',
    to: 'Reset your password',
  },
];

for (const { name, open, link, to } of LINKS) {
  test(`with someone signed in: ${name} stays signed out, until a reload`, async ({
    page,
    world,
  }) => {
    await benSignsIn(page, world);
    await open(page, world);
    await page.getByRole('link', { name: link, exact: true }).click();
    await expectGuestScreen(page, to);
    // The flag is not left in the history entry.
    await expect.poll(() => page.evaluate(() => history.state?.usr ?? null)).toBeNull();
    await page.reload();
    await expectBensHome(page);
  });
}

async function refusedAsInactive(page: Page, world: World) {
  const account = world.add(
    person('customer', { email: 'off@casa-test.invalid', status: 'inactive' }),
  );
  await page.goto(world.resetLink(account.email));
  await save(page);
  await expect(page.getByRole('alert')).toContainText(INACTIVE);
  return account;
}

test('refused as inactive, then an unverified sign-in, then Back to sign in', async ({
  page,
  world,
}) => {
  await benSignsIn(page, world);
  await refusedAsInactive(page, world);
  const account = unverified(world);
  await fillSignIn(page, account.email);
  await expectGuestScreen(page, 'Check your email');
  await expect(page.getByText(`link we sent to ${account.email}`)).toBeVisible();
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await expectGuestScreen(page, WELCOME);
});

test('Back after signing in from there goes home, not to a signed-out screen', async ({
  page,
  world,
}) => {
  await benSignsIn(page, world);
  await page.goto('/confirm-email');
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await expect(heading(page, WELCOME)).toBeVisible();
  await fillSignIn(page, 'admin@casa-test.invalid');
  await page.waitForURL('**/admin');
  await expect(page.getByText('Sample admin')).toBeVisible();
  // Back to Sign up, then to the first Sign in, the one reached with the flag.
  for (let step = 0; step < 2; step++) {
    await page.goBack();
    await page.waitForURL('**/admin');
    await expect(page.getByText('Sample admin')).toBeVisible();
  }
});

test('AC-44 opening Sign in directly still goes home after a link screen', async ({
  page,
  world,
}) => {
  await benSignsIn(page, world);
  await page.goto('/confirm-email');
  await expect(heading(page, 'Link not valid')).toBeVisible();
  await page.goto('/sign-in');
  await expectBensHome(page);
});

test('someone else signing in from another tab ends the signed-out screens', async ({
  page,
  context,
  world,
}) => {
  await benSignsIn(page, world);
  await page.goto('/confirm-email');
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await expectGuestScreen(page, WELCOME);
  const other = await context.newPage();
  await other.goto(world.confirmLink(CUSTOMER));
  await fillConfirm(other, CUSTOMER);
  await other.waitForURL('**/my-appointments');
  await page.waitForURL('**/my-appointments');
  await expect(heading(page, 'A little time for yourself.')).toBeVisible();
  await expect(page.getByText('Ben Cruz')).toHaveCount(0);
});

test('a refused Google sign-in from there stays on Sign in', async ({ page, world }) => {
  await benSignsIn(page, world);
  await refusedAsInactive(page, world);
  world.googleEmail = 'off@casa-test.invalid';
  await googleButton(page).click();
  await page.getByRole('link', { name: 'Use this account' }).click();
  await expect(page.getByRole('alert')).toContainText(INACTIVE);
  await expectGuestScreen(page, WELCOME);
});

for (const screen of ['confirm', 'reset'] as const) {
  test(`with someone signed in, ${screen}: the server still calls unverified`, async ({
    page,
    world,
  }) => {
    await benSignsIn(page, world);
    const account = unverified(world);
    world.apiFault = { status: 403, code: 'email_unverified' };
    if (screen === 'confirm') {
      await page.goto(world.confirmLink(account.email));
      await fillConfirm(page, account.email);
    } else {
      await page.goto(world.resetLink(account.email));
      await save(page);
    }
    await expectGuestScreen(page, 'Check your email');
    await expect(page.getByText(`link we sent to ${account.email}`)).toBeVisible();
  });
}

/** Resolves once the app has finished with a temporary session it will not use. */
const discarded = (page: Page) => page.waitForResponse('**/auth/v1/logout**');
/** Time for a late answer to do whatever it would do. */
const settle = (page: Page) => page.waitForTimeout(500);

for (const [name, code] of [
  ['unverified', 'email_unverified'],
  ['refused', 'account_inactive'],
] as const) {
  test(`a late ${name} answer does not move a person who has left confirm`, async ({
    page,
    world,
  }) => {
    const account = unverified(world);
    world.apiFault = { status: 403, code };
    await page.goto(world.confirmLink(account.email));
    const release = world.hold();
    await fillConfirm(page, account.email);
    await page.getByRole('link', { name: 'Already verified? Sign in.' }).click();
    await expect(heading(page, WELCOME)).toBeVisible();
    const done = discarded(page);
    release();
    await done;
    await settle(page);
    await expect(heading(page, WELCOME)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

for (const screen of ['confirm', 'reset'] as const) {
  test(`${screen}: a late "expired" for the first link leaves the second one's form`, async ({
    page,
    world,
  }) => {
    const account = unverified(world);
    const link = () =>
      screen === 'confirm' ? world.confirmLink(account.email) : world.resetLink(account.email);
    const first = link();
    const second = link();
    world.expire(first);
    await page.goto(first);
    const release = world.hold();
    if (screen === 'confirm') await fillConfirm(page, account.email);
    else await save(page);
    await openInSameTab(page, second);
    const box = screen === 'confirm' ? passwordBox(page) : newBox(page);
    await expect(box).toHaveValue('');
    const answered = page.waitForResponse('**/auth/v1/verify**');
    release();
    await answered;
    await settle(page);
    await expect(box).toBeVisible();
    await expect(heading(page, 'Link not valid')).toHaveCount(0);
    // And the second link works.
    if (screen === 'confirm') {
      await emailBox(page).fill(account.email);
      await passwordBox(page).fill('correct-horse-battery');
      await captchaReady(page);
      await confirmButton(page).click();
    } else {
      await save(page);
    }
    await page.waitForURL('**/my-appointments');
  });
}
