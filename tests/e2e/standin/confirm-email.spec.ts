// Confirm your email (screen spec 5.3), against stand-ins.

import {
  address,
  BUSINESS,
  confirmButton,
  fillConfirm,
  INACTIVE,
  INVALID,
  openInSameTab,
  sendAgain,
} from './email-links.ts';
import {
  captchaReady,
  emailBox,
  expect,
  expectNoSession,
  heading,
  kept,
  passwordBox,
  PASSWORD,
  person,
  signIn,
  test,
  type World,
} from './stand-ins.ts';

const unverified = (world: World) => world.add(person('customer', { status: 'unverified' }));

test('AC-13 opening the link alone sends nothing, and takes the token off the address', async ({
  page,
  world,
}) => {
  const link = world.confirmLink(unverified(world).email);
  await page.goto(link);
  await expect(heading(page, 'Confirm your email')).toBeFocused();
  await expect(page).toHaveTitle(`Confirm your email | ${BUSINESS}`);
  await expect(page.getByText('Enter the email and password you signed up with.')).toBeVisible();
  await captchaReady(page);
  expect(address(page)).toBe('/confirm-email');
  expect(
    await page.evaluate(
      () => (window as unknown as { standinCaptcha: { hashOnLoad: string } }).standinCaptcha.hashOnLoad,
    ),
  ).toBe('');
  expect(await kept(page)).not.toContain(link.split('=')[1]);
  expect(world.authCalls).toEqual([]);
  expect(world.apiCalls).toEqual([]);
});

test('AC-13 the right email and password verify and sign in', async ({ page, world }) => {
  const account = unverified(world);
  await page.goto('about:blank');
  await page.goto(world.confirmLink(account.email));
  await fillConfirm(page, account.email.toUpperCase());
  await page.waitForURL('**/my-appointments');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  expect(world.calls('verify')[0]!.body).toMatchObject({ email: account.email, type: 'email' });
  // The used link's entry is gone, so Back leaves the app.
  await page.goBack();
  expect(page.url()).toBe('about:blank');
});

test('AC-18 an already verified account with the right password is signed in', async ({
  page,
  world,
}) => {
  await page.goto(world.confirmLink('admin@casa-test.invalid'));
  await fillConfirm(page, 'admin@casa-test.invalid');
  await page.waitForURL('**/admin');
  expect(world.calls('verify')).toEqual([]);
});

test('AC-13 AC-24 wrong details leave the link unused, and offer Forgot password', async ({
  page,
  world,
}) => {
  const account = unverified(world);
  await page.goto(world.confirmLink(account.email));
  await fillConfirm(page, account.email, 'wrong-password');
  const alert = page.getByRole('alert');
  await expect(alert).toBeFocused();
  await expect(alert).toContainText('The email or password is not correct.');
  await expect(alert).toContainText('If you did not choose this password, use Forgot password.');
  await expect(emailBox(page)).toHaveValue(account.email);
  await expect(passwordBox(page)).toHaveValue('');
  expect(world.calls('verify')).toEqual([]);
  const sent = world.calls('password')[0]!.body.gotrue_meta_security;
  expect(JSON.stringify(sent)).toContain('token-');
  expect(await kept(page)).not.toContain('wrong-password');
  expect(await kept(page)).not.toContain(account.email);

  await alert.getByRole('link', { name: 'Forgot password' }).click();
  await expect(heading(page, 'Reset your password')).toBeVisible();
  await expect(emailBox(page)).toHaveValue(account.email);

  // Back brings neither the email nor the password to the next person.
  await page.goBack();
  await expect(heading(page, 'Link not valid')).toBeVisible();
  await expect(emailBox(page)).toHaveValue('');
});

test('AC-13 after a wrong password the same link still works', async ({ page, world }) => {
  const account = unverified(world);
  await page.goto(world.confirmLink(account.email));
  await fillConfirm(page, account.email, 'wrong-password');
  await expect(page.getByRole('alert')).toBeVisible();
  await captchaReady(page);
  await passwordBox(page).fill(PASSWORD);
  await confirmButton(page).click();
  await page.waitForURL('**/my-appointments');
});

test('an empty form is checked, and nothing is sent', async ({ page, world }) => {
  await page.goto(world.confirmLink('a@casa-test.invalid'));
  await confirmButton(page).click();
  await expect(emailBox(page)).toBeFocused();
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter your email.');
  await expect(passwordBox(page)).toHaveAccessibleDescription('Enter your password.');
  expect(world.authCalls).toEqual([]);
});

test('an inactive account is refused as on Sign in', async ({ page, world }) => {
  const account = world.add(person('customer', { status: 'inactive' }));
  await page.goto(world.confirmLink(account.email));
  await fillConfirm(page, account.email);
  await expect(page.getByRole('alert')).toContainText(INACTIVE);
  await expect(heading(page, 'Confirm your email')).toBeVisible();
  await expect(passwordBox(page)).toHaveValue('');
  await expectNoSession(page);
});

test('AC-51 an account with no profile gets the 403 page', async ({ page, world }) => {
  const account = world.add(person('customer', { status: 'no_profile' }));
  await page.goto(world.confirmLink(account.email));
  await fillConfirm(page, account.email);
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByText('Reference code: 7KQ2M9XA')).toBeVisible();
  await expectNoSession(page);
});

test('an account the server still calls unverified goes to Check your email', async ({
  page,
  world,
}) => {
  const account = unverified(world);
  // Confirmed for Auth, not for the API.
  world.apiFault = { status: 403, code: 'email_unverified' };
  await page.goto(world.confirmLink(account.email));
  await fillConfirm(page, account.email);
  await expect(heading(page, 'Check your email')).toBeVisible();
  await expect(page.getByText(`link we sent to ${account.email}`)).toBeVisible();
  await expectNoSession(page);
});

for (const [name, fault, text] of [
  ['AC-24 the try limit', { status: 429, code: 'over_request_rate_limit' }, 'Too many requests'],
  ['a network failure', 'offline', 'This service is not available right now.'],
  ['an unexpected error', { status: 400, code: 'something_new' }, 'Reference code: B-'],
  [
    'a refused security check',
    { status: 400, code: 'captcha_failed' },
    'The security check did not pass.',
  ],
] as const) {
  test(`${name} keeps both values`, async ({ page, world }) => {
    world.authFaults.password = fault;
    await page.goto(world.confirmLink('a@casa-test.invalid'));
    await fillConfirm(page, 'a@casa-test.invalid');
    await expect(page.getByRole('alert')).toContainText(text);
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(page.getByText('SECRET-PROVIDER-TEXT')).toHaveCount(0);
    await expect(emailBox(page)).toHaveValue('a@casa-test.invalid');
    await expect(passwordBox(page)).toHaveValue(PASSWORD);
  });
}

test('double presses send one request', async ({ page, world }) => {
  const account = unverified(world);
  await page.goto(world.confirmLink(account.email));
  const release = world.hold();
  await fillConfirm(page, account.email);
  const pending = page.getByRole('button', { name: 'Confirming...' });
  await expect(pending).toHaveAttribute('aria-disabled', 'true');
  await pending.click({ force: true });
  await passwordBox(page).press('Enter');
  // Nothing of a signed-in screen while the answer is awaited.
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  release();
  await page.waitForURL('**/my-appointments');
  expect(world.calls('password')).toHaveLength(1);
  expect(world.calls('verify')).toHaveLength(1);
});

for (const [name, link] of [
  ['no token', '/confirm-email'],
  ['a broken token', '/confirm-email#token=abc'],
  ['the wrong kind of token', '/confirm-email#token_hash=abc123'],
] as const) {
  test(`AC-18 ${name} shows Link not valid at once`, async ({ page, world }) => {
    await page.goto(link);
    await expect(heading(page, 'Link not valid')).toBeVisible();
    await expect(page).toHaveTitle(`Link not valid | ${BUSINESS}`);
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(page.getByRole('alert')).toContainText(INVALID);
    await expect(passwordBox(page)).toHaveCount(0);
    expect(address(page)).toBe('/confirm-email');
    expect(world.authCalls).toEqual([]);
  });
}

for (const state of ['expired', 'used'] as const) {
  test(`AC-18 an ${state} link says so, makes no session, and can be sent again`, async ({
    page,
    context,
    world,
  }) => {
    await page.clock.install();
    const account = unverified(world);
    const link = world.confirmLink(account.email);
    if (state === 'expired') world.expire(link);
    else {
      // Used once, and the account is still unverified, as after a newer sign-up.
      const first = await context.newPage();
      await first.goto(link);
      await fillConfirm(first, account.email);
      await first.waitForURL('**/my-appointments');
      await first.getByRole('button', { name: 'Sign out' }).click();
      await expect(heading(first, 'Welcome to Casa Paraiso')).toBeVisible();
      await first.close();
      account.status = 'unverified';
    }
    await page.goto(link);
    await fillConfirm(page, account.email);
    await expect(heading(page, 'Link not valid')).toBeVisible();
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(page.getByRole('alert')).toContainText(INVALID);
    await expect(passwordBox(page)).toHaveCount(0);
    await expectNoSession(page);

    // The email just typed is there, and the password is not anywhere.
    await expect(emailBox(page)).toHaveValue(account.email);
    await captchaReady(page);
    await sendAgain(page).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Verification link sent.' }),
    ).toBeFocused();
    await expect(page.getByText(/You can send again in (60|59) seconds\./)).toBeVisible();
    await expect(sendAgain(page)).toHaveAttribute('aria-disabled', 'true');
    await sendAgain(page).click({ force: true });
    await emailBox(page).press('Enter');
    expect(world.calls('resend')).toHaveLength(1);

    // The wait is the one Check your email has, and goes on there.
    await page.getByRole('link', { name: 'Sign in' }).click();
    await page.getByRole('link', { name: 'Create an account' }).click();
    await page.evaluate(() => {
      history.pushState(null, '', '/check-email');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(heading(page, 'Check your email')).toBeVisible();
    await expect(sendAgain(page)).toHaveAttribute('aria-disabled', 'true');
    await page.clock.fastForward('01:01');
    await expect(sendAgain(page)).not.toHaveAttribute('aria-disabled');
  });
}

test('Link not valid: the email is checked, and a failure says so', async ({ page, world }) => {
  world.authFaults.resend = 'offline';
  await page.goto('/confirm-email');
  await captchaReady(page);
  await sendAgain(page).click();
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter your email.');
  await emailBox(page).fill('a@casa-test.invalid');
  await sendAgain(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'not available' })).toBeFocused();
  await expect(emailBox(page)).toHaveValue('a@casa-test.invalid');
});

test('a second link opened in the same tab is read as a new one', async ({ page, world }) => {
  const account = unverified(world);
  const first = world.confirmLink(account.email);
  const second = world.confirmLink(account.email);
  world.expire(first);

  await page.goto('/confirm-email');
  await expect(heading(page, 'Link not valid')).toBeVisible();
  await openInSameTab(page, first);
  await expect(heading(page, 'Confirm your email')).toBeFocused();
  expect(address(page)).toBe('/confirm-email');
  await emailBox(page).fill('typed@casa-test.invalid');
  await passwordBox(page).fill('typed-password');

  await openInSameTab(page, second);
  await expect(emailBox(page)).toHaveValue('');
  await expect(passwordBox(page)).toHaveValue('');
  expect(address(page)).toBe('/confirm-email');
  await fillConfirm(page, account.email);
  await page.waitForURL('**/my-appointments');
  expect(world.calls('verify')[0]!.body.token).toBe(second.split('=')[1]);
});

test('someone else signed in here: the form shows, and afterwards only the new person', async ({
  page,
  world,
}) => {
  const account = unverified(world);
  await signIn(page, world.add(person('receptionist', { name: 'Ben Cruz' })));
  await page.goto(world.confirmLink(account.email));
  await expect(heading(page, 'Confirm your email')).toBeFocused();
  await expect(page.getByText('Ben Cruz')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);

  await fillConfirm(page, account.email);
  await page.waitForURL('**/my-appointments');
  await expect(page.getByText(account.name)).toBeVisible();
  await expect(page.getByText('Ben Cruz')).toHaveCount(0);
  // Back reaches Ben's old home address, as the new person: wait for that screen first.
  await page.goBack();
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
  await expect(page.getByText(account.name)).toBeVisible();
  await expect(page.getByText('Ben Cruz')).toHaveCount(0);
});

test('AC-54 the whole screen works with the keyboard alone', async ({ page, world }) => {
  const account = unverified(world);
  await page.goto(world.confirmLink(account.email));
  await captchaReady(page);
  await expect(heading(page, 'Confirm your email')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(emailBox(page)).toBeFocused();
  await page.keyboard.type(account.email);
  await page.keyboard.press('Tab');
  await expect(passwordBox(page)).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(passwordBox(page)).toHaveAttribute('type', 'text');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Stand-in check' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(confirmButton(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Already verified? Sign in.' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/my-appointments');
});
