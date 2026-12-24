// Set a new password (screen spec 5.6), against stand-ins.

import type { Page } from '@playwright/test';
import {
  address,
  againBox,
  BUSINESS,
  INACTIVE,
  INVALID,
  NEW_PASSWORD,
  newBox,
  openInSameTab,
  save,
  saveButton,
  toast,
} from './email-links.ts';
import {
  expect,
  expectNoSession,
  fillSignIn,
  heading,
  kept,
  PASSWORD,
  person,
  signIn,
  test,
} from './stand-ins.ts';

const CUSTOMER = 'customer@casa-test.invalid';
const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sign out' });

test('AC-25 the link opens a form asking for the new password twice, and sends nothing', async ({
  page,
  world,
}) => {
  const link = world.resetLink(CUSTOMER);
  await page.goto(link);
  await expect(heading(page, 'Set a new password')).toBeFocused();
  await expect(page).toHaveTitle(`Set a new password | ${BUSINESS}`);
  await expect(page.getByText(BUSINESS, { exact: true })).toBeVisible();
  await expect(newBox(page)).toHaveAccessibleDescription('At least 8 characters.');
  await expect(againBox(page)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Security check' })).toHaveCount(0);
  expect(address(page)).toBe('/reset-password');
  expect(await kept(page)).not.toContain(link.split('=')[1]);
  await expectNoSession(page);
  expect(world.authCalls).toEqual([]);
  expect(world.apiCalls).toEqual([]);
});

test('AC-26 after saving, the person is home, and only the new password works', async ({
  page,
  world,
}) => {
  await page.goto('about:blank');
  await page.goto(world.resetLink(CUSTOMER));
  await save(page);
  await page.waitForURL('**/my-appointments');
  await expect(toast(page)).toBeVisible();
  await expect(signOutButton(page)).toBeVisible();
  await expect(heading(page, 'A little time for yourself.')).toBeFocused();
  expect(await kept(page)).not.toContain(NEW_PASSWORD);

  await page.goBack();
  expect(page.url()).toBe('about:blank');

  await page.goto('/my-appointments');
  await signOutButton(page).click();
  await fillSignIn(page, CUSTOMER, PASSWORD);
  await expect(page.getByRole('alert')).toContainText('The email or password is not correct.');
  await fillSignIn(page, CUSTOMER, NEW_PASSWORD);
  await page.waitForURL('**/my-appointments');
});

test('AC-29 an unverified person who resets is then verified', async ({ page, world }) => {
  const account = world.add(person('customer', { status: 'unverified' }));
  await page.goto(world.resetLink(account.email));
  await save(page);
  await page.waitForURL('**/my-appointments');
  await expect(signOutButton(page)).toBeVisible();
});

test('the passwords are checked before the link is used', async ({ page, world }) => {
  await page.goto(world.resetLink(CUSTOMER));
  await saveButton(page).click();
  await expect(newBox(page)).toBeFocused();
  await expect(newBox(page)).toHaveAccessibleDescription('At least 8 characters. Enter a password.');
  await expect(againBox(page)).toHaveAccessibleDescription('Enter the password again.');
  await newBox(page).fill('short');
  await againBox(page).fill('other');
  await saveButton(page).click();
  await expect(newBox(page)).toHaveAccessibleDescription(
    'At least 8 characters. Use at least 8 characters.',
  );
  await expect(againBox(page)).toHaveAccessibleDescription('The passwords do not match.');
  expect(world.authCalls).toEqual([]);
});

for (const [name, code, message] of [
  ['the old password', 'same_password', 'Choose a password you have not used for this account.'],
  [
    'a password the service rejects',
    'weak_password',
    'This password is not accepted. Choose a different one.',
  ],
] as const) {
  test(`${name} is said on the first field, and another one can be saved`, async ({
    page,
    world,
  }) => {
    world.authFaults.update = { status: 422, code };
    await page.goto(world.resetLink(CUSTOMER));
    await save(page);
    await expect(newBox(page)).toBeFocused();
    await expect(newBox(page)).toHaveAccessibleDescription(`At least 8 characters. ${message}`);
    await expect(newBox(page)).toHaveValue(NEW_PASSWORD);
    await expectNoSession(page);
    delete world.authFaults.update;
    await save(page, 'yet-another-secret');
    await page.waitForURL('**/my-appointments');
    expect(world.calls('verify')).toHaveLength(1);
  });
}

for (const [name, fault, text] of [
  ['a network failure', 'offline', 'This service is not available right now.'],
  ['AC-24 the try limit', { status: 429, code: 'over_request_rate_limit' }, 'Too many requests'],
  ['an unexpected error', { status: 400, code: 'something_new' }, 'Reference code: B-'],
] as const) {
  test(`${name} on saving keeps both values, and the retry reuses the link`, async ({
    page,
    world,
  }) => {
    world.authFaults.update = fault;
    await page.goto(world.resetLink(CUSTOMER));
    await save(page);
    await expect(page.getByRole('alert')).toContainText(text);
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(page.getByText('SECRET-PROVIDER-TEXT')).toHaveCount(0);
    await expect(newBox(page)).toHaveValue(NEW_PASSWORD);
    await expect(againBox(page)).toHaveValue(NEW_PASSWORD);
    await expectNoSession(page);
    delete world.authFaults.update;
    await saveButton(page).click();
    await page.waitForURL('**/my-appointments');
    expect(world.calls('verify')).toHaveLength(1);
  });
}

test('saved, but the home cannot be reached: Save again finishes', async ({ page, world }) => {
  world.apiFault = 'offline';
  await page.goto(world.resetLink(CUSTOMER));
  await save(page);
  await expect(page.getByRole('alert')).toContainText('This service is not available');
  await expectNoSession(page);
  world.apiFault = null;
  await saveButton(page).click();
  await page.waitForURL('**/my-appointments');
  await expect(toast(page)).toBeVisible();
});

for (const [name, link] of [
  ['no token', '/reset-password'],
  ['a broken token', '/reset-password#token_hash=%3Cb%3E'],
] as const) {
  test(`AC-27 ${name} shows Link not valid at once`, async ({ page, world }) => {
    await page.goto(link);
    await expect(heading(page, 'Link not valid')).toBeVisible();
    await expect(page).toHaveTitle(`Link not valid | ${BUSINESS}`);
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(page.getByRole('alert')).toContainText(INVALID);
    await expect(newBox(page)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
    expect(address(page)).toBe('/reset-password');
    expect(world.authCalls).toEqual([]);
    await page.getByRole('link', { name: 'Request a new link' }).click();
    await expect(heading(page, 'Reset your password')).toBeVisible();
  });
}

test('AC-32 saving from an expired link saves nothing', async ({ page, world }) => {
  const link = world.resetLink(CUSTOMER);
  world.expire(link);
  await page.goto(link);
  await save(page);
  await expect(heading(page, 'Link not valid')).toBeVisible();
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(page.getByRole('alert')).toContainText(INVALID);
  await expect(newBox(page)).toHaveCount(0);
  expect(world.calls('update')).toEqual([]);
  await expectNoSession(page);
});

test('AC-27 a link used twice changes nothing the second time', async ({ page, context, world }) => {
  const link = world.resetLink(CUSTOMER);
  await page.goto(link);
  await save(page);
  await page.waitForURL('**/my-appointments');
  await signOutButton(page).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();

  const second = await context.newPage();
  await second.goto(link);
  await save(second, 'yet-another-secret');
  await expect(heading(second, 'Link not valid')).toBeVisible();
  expect(world.calls('update')).toHaveLength(1);
});

test('AC-30 an inactive person ends on Sign in with the notice', async ({ page, world }) => {
  const account = world.add(person('customer', { status: 'inactive' }));
  await page.goto(world.resetLink(account.email));
  await save(page);
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(INACTIVE);
  await expect(page.getByRole('alert')).toBeFocused();
  expect(address(page)).toBe('/sign-in');
  await expect(toast(page)).toHaveCount(0);
  await expectNoSession(page);
  await page.reload();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeFocused();
  await expect(page.getByText(INACTIVE)).toHaveCount(0);
});

test('AC-30 beside another signed-in person, Sign in still says so and their session stays', async ({
  page,
  world,
}) => {
  const other = world.add(person('receptionist', { name: 'Ben Cruz' }));
  const account = world.add(person('customer', { status: 'inactive' }));
  await signIn(page, other);
  await page.goto(world.resetLink(account.email));
  await save(page);
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(INACTIVE);
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(page.getByText('Ben Cruz')).toHaveCount(0);
  expect(address(page)).toBe('/sign-in');
  expect(await page.evaluate(() => localStorage.getItem('casa.auth'))).toContain(other.email);

  // Signing in from here still works, also for the person whose session it was.
  await fillSignIn(page, other.email);
  await page.waitForURL('**/reception');
  await expect(page.getByText('Ben Cruz')).toBeVisible();
});

test('AC-30 beside another session, a different person can sign in from there', async ({
  page,
  world,
}) => {
  const account = world.add(person('customer', { status: 'inactive' }));
  await signIn(page, person('receptionist'));
  await page.goto(world.resetLink(account.email));
  await save(page);
  await expect(page.getByRole('alert')).toContainText(INACTIVE);
  await fillSignIn(page, 'admin@casa-test.invalid');
  await page.waitForURL('**/admin');
  await expect(page.getByText('Sample admin')).toBeVisible();
});

test('AC-31 another browser is signed out when its session can no longer continue', async ({
  page,
  browser,
  world,
}) => {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  await world.attach(context);
  const other = await context.newPage();
  await signIn(other, person('customer'));

  await page.goto(world.resetLink(CUSTOMER));
  await save(page);
  await page.waitForURL('**/my-appointments');

  // As Supabase does after a reset: the older session is refused. Stood in for here.
  world.apiFault = { status: 401, code: 'unauthenticated' };
  world.authFaults.refresh = { status: 400, code: 'refresh_token_not_found' };
  await other.reload();
  await expect(other.getByText('Your session has ended. Please sign in again.')).toBeVisible();
  await expectNoSession(other);
  await context.close();
});

test('AC-51 an account with no profile gets the 403 page', async ({ page, world }) => {
  const account = world.add(person('customer', { status: 'no_profile' }));
  await page.goto(world.resetLink(account.email));
  await save(page);
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
  await expect(signOutButton(page)).toBeVisible();
  await expectNoSession(page);
});

test('double presses use the link once and save once', async ({ page, world }) => {
  await page.goto(world.resetLink(CUSTOMER));
  const release = world.hold();
  await save(page);
  const pending = page.getByRole('button', { name: 'Saving...' });
  await expect(pending).toHaveAttribute('aria-disabled', 'true');
  await pending.click({ force: true });
  await againBox(page).press('Enter');
  await expect(signOutButton(page)).toHaveCount(0);
  release();
  await page.waitForURL('**/my-appointments');
  expect(world.calls('verify')).toHaveLength(1);
  expect(world.calls('update')).toHaveLength(1);
});

test('leaving without saving leaves the person signed out', async ({ page, world }) => {
  world.authFaults.update = 'offline';
  await page.goto(world.resetLink(CUSTOMER));
  await save(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.goto('/my-appointments');
  await expect(heading(page, 'Please sign in.')).toBeVisible();
  await expectNoSession(page);
});

test('a second link opened in the same tab is read as a new one', async ({ page, world }) => {
  const first = world.resetLink(CUSTOMER);
  const second = world.resetLink(CUSTOMER);
  world.expire(first);
  await page.goto(first);
  await save(page);
  await expect(heading(page, 'Link not valid')).toBeVisible();

  await openInSameTab(page, second);
  await expect(heading(page, 'Set a new password')).toBeFocused();
  expect(address(page)).toBe('/reset-password');
  await expect(newBox(page)).toHaveValue('');
  await save(page);
  await page.waitForURL('**/my-appointments');
});

test('a second link clears what was typed for the first', async ({ page, world }) => {
  await page.goto(world.resetLink(CUSTOMER));
  await newBox(page).fill('typed-by-the-first');
  await openInSameTab(page, world.resetLink('admin@casa-test.invalid'));
  await expect(newBox(page)).toHaveValue('');
  await save(page);
  await page.waitForURL('**/admin');
});

for (const [who, role] of [
  ['another person', 'receptionist'],
  ['the same person', 'admin'],
] as const) {
  test(`with ${who} signed in, the form shows and only the resetting person follows`, async ({
    page,
    world,
  }) => {
    const before =
      role === 'admin'
        ? world.add(person('admin', { name: 'Sample admin' }))
        : world.add(person('receptionist', { name: 'Ben Cruz' }));
    await signIn(page, before);
    await page.goto(world.resetLink('admin@casa-test.invalid'));
    await expect(heading(page, 'Set a new password')).toBeFocused();
    await expect(page.getByText(before.name)).toHaveCount(0);
    await expect(signOutButton(page)).toHaveCount(0);
    await save(page);
    await page.waitForURL('**/admin');
    await expect(page.getByText('Sample admin')).toBeVisible();
    await expect(page.getByText('Ben Cruz')).toHaveCount(0);
    // Back reaches the old home address, as the new person: wait for that screen first.
    await page.goBack();
    await expect(
      heading(
        page,
        role === 'admin' ? 'Today at Casa Paraiso' : 'You do not have access to this page.',
      ),
    ).toBeVisible();
    await expect(page.getByText('Sample admin')).toBeVisible();
    await expect(page.getByText('Ben Cruz')).toHaveCount(0);
  });
}

test('AC-54 the whole screen works with the keyboard alone', async ({ page, world }) => {
  await page.goto(world.resetLink(CUSTOMER));
  await expect(heading(page, 'Set a new password')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(newBox(page)).toBeFocused();
  await page.keyboard.type(NEW_PASSWORD);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(againBox(page)).toBeFocused();
  await page.keyboard.type(NEW_PASSWORD);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Show confirm password' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(againBox(page)).toHaveAttribute('type', 'text');
  await page.keyboard.press('Tab');
  await expect(saveButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/my-appointments');
});
