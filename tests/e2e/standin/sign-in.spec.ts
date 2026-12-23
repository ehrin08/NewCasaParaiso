import { HOMES, ROLE_HOME } from '../../../shared/roles.ts';
import {
  captchaReady,
  emailBox,
  expect,
  expectNoSession,
  fillSignIn,
  heading,
  kept,
  PASSWORD,
  passwordBox,
  person,
  signIn,
  signInButton,
  test,
} from './stand-ins.ts';

const WRONG = 'The email or password is not correct.';

for (const role of ['super_admin', 'admin', 'receptionist', 'therapist', 'customer'] as const) {
  test(`AC-19 AC-39 ${role} signs in and reaches their home page`, async ({ page }) => {
    await signIn(page, person(role));
    expect(new URL(page.url()).pathname).toBe(HOMES[ROLE_HOME[role]].path);
  });
}

test('empty and wrong fields are marked, and the first one is focused', async ({ page, world }) => {
  await page.goto('/sign-in');
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeFocused();
  await expect(page).toHaveTitle('Sign in | Casa Paraiso Body and Wellness Spa');

  await signInButton(page).click();
  await expect(emailBox(page)).toBeFocused();
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter your email.');
  await expect(passwordBox(page)).toHaveAccessibleDescription('Enter your password.');
  await expect(passwordBox(page)).toHaveAttribute('aria-invalid', 'true');

  await emailBox(page).fill('ana@');
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter a valid email address.');
  await emailBox(page).fill('ana@example.com');
  await expect(emailBox(page)).not.toHaveAttribute('aria-invalid');
  expect(world.authCalls).toEqual([]);
});

test('leaving an empty field says nothing; leaving a wrong one does', async ({ page }) => {
  await page.goto('/sign-in');
  await emailBox(page).focus();
  await page.keyboard.press('Tab');
  await expect(emailBox(page)).not.toHaveAttribute('aria-invalid');
  await emailBox(page).fill('ana@');
  await page.keyboard.press('Tab');
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter a valid email address.');
});

test('the password button names what it will do', async ({ page }) => {
  await page.goto('/sign-in');
  await passwordBox(page).fill('secret');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(passwordBox(page)).toHaveAttribute('type', 'text');
  const hide = page.getByRole('button', { name: 'Hide password' });
  await expect(hide).toHaveText('Hide');
  await expect(hide).not.toHaveAttribute('aria-pressed');
  await hide.click();
  await expect(passwordBox(page)).toHaveAttribute('type', 'password');
});

test('AC-20 a wrong password and an unknown email look the same', async ({ page }) => {
  await page.goto('/sign-in');
  for (const [email, password] of [
    ['customer@casa-test.invalid', 'wrong-password'],
    ['nobody@casa-test.invalid', PASSWORD],
  ] as const) {
    await fillSignIn(page, email, password);
    const alert = page.getByRole('alert');
    await expect(alert).toContainText(WRONG);
    await expect(alert).toBeFocused();
    await expect(emailBox(page)).toHaveValue(email);
    await expect(passwordBox(page)).toHaveValue('');
    await expectNoSession(page);
  }
});

test('the email is trimmed and lower-cased before it is sent', async ({ page, world }) => {
  await page.goto('/sign-in');
  await fillSignIn(page, '  Customer@Casa-Test.invalid ');
  await page.waitForURL('**/my-appointments');
  expect(world.calls('password')[0]!.body.email).toBe('customer@casa-test.invalid');
});

test('AC-21 an unverified account goes to Check your email and can resend', async ({
  page,
  world,
}) => {
  const account = world.add(person('customer', { email: 'new@casa-test.invalid', status: 'unverified' }));
  await page.goto('/sign-in');
  await fillSignIn(page, account.email);
  await expect(heading(page, 'Check your email')).toBeFocused();
  await expect(
    page.getByText(`Your email is not verified yet. Open the link we sent to ${account.email}`),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/check-email');
  await expectNoSession(page);
  expect(await kept(page)).not.toContain(account.email);

  await captchaReady(page);
  await page.getByRole('button', { name: 'Send it again' }).click();
  await expect(page.getByText('Verification link sent.')).toBeVisible();
  expect(world.calls('resend')[0]!.body.email).toBe(account.email);

  await page.goBack();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
});

test('AC-21 a wrong password for an unverified account says only that', async ({ page, world }) => {
  const account = world.add(person('customer', { email: 'new@casa-test.invalid', status: 'unverified' }));
  await page.goto('/sign-in');
  await fillSignIn(page, account.email, 'wrong-password');
  await expect(page.getByRole('alert')).toContainText(WRONG);
});

test('AC-22 an inactive account sees the message and keeps no session', async ({ page, world }) => {
  const account = world.add(person('customer', { status: 'inactive' }));
  await page.goto('/sign-in');
  await fillSignIn(page, account.email);
  await expect(page.getByRole('alert')).toContainText(
    'This account is inactive. Please contact an administrator.',
  );
  await expect(passwordBox(page)).toHaveValue('');
  await expectNoSession(page);
  await page.goto('/my-appointments');
  await expect(heading(page, 'Please sign in.')).toBeVisible();
});

test('an account with no profile gets the 403 page, outside the sign-in layout', async ({
  page,
  world,
}) => {
  const account = world.add(person('customer', { status: 'no_profile' }));
  await page.goto('/sign-in');
  await fillSignIn(page, account.email);
  await expect(heading(page, 'You do not have access to this page.')).toBeFocused();
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Pause movement' })).toHaveCount(0);
  await expectNoSession(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
});

for (const [name, fault, lines] of [
  [
    'AC-24 the request limit',
    { status: 429, code: 'over_request_rate_limit' },
    ['Too many requests were sent.', 'Wait a little, then try again.'],
  ],
  [
    'the network down',
    'offline',
    ['This service is not available right now.', 'Check your connection, then try again.'],
  ],
  [
    'an unexpected error',
    { status: 500, code: 'unexpected_failure' },
    ['We could not complete that request.', 'Reference code: B-'],
  ],
  [
    'a refused security token',
    { status: 400, code: 'captcha_failed' },
    ['The security check did not pass. Please try again.'],
  ],
] as const) {
  test(`${name}: the alert says so, without provider text, and fields keep their values`, async ({
    page,
    world,
  }) => {
    world.authFaults.password = fault;
    await page.goto('/sign-in');
    await fillSignIn(page, 'customer@casa-test.invalid');
    const alert = page.getByRole('alert');
    for (const line of lines) await expect(alert).toContainText(line);
    await expect(alert).toBeFocused();
    await expect(page.getByText('SECRET-PROVIDER-TEXT')).toHaveCount(0);
    await expect(emailBox(page)).toHaveValue('customer@casa-test.invalid');
    await expect(passwordBox(page)).toHaveValue(PASSWORD);
  });
}

test('the form ignores presses while it is being sent, and Enter submits it', async ({
  page,
  world,
}) => {
  const release = world.hold();
  await page.goto('/sign-in');
  await emailBox(page).fill('customer@casa-test.invalid');
  await passwordBox(page).fill(PASSWORD);
  await captchaReady(page);
  await passwordBox(page).press('Enter');
  const pending = page.getByRole('button', { name: 'Signing in...' });
  await expect(pending).toHaveAttribute('aria-disabled', 'true');
  await pending.click({ force: true });
  await passwordBox(page).press('Enter');
  release();
  await page.waitForURL('**/my-appointments');
  expect(world.calls('password')).toHaveLength(1);
});

test('AC-44 a signed-in person opening Sign in or Sign up goes home', async ({ page }) => {
  await signIn(page, person('receptionist'));
  for (const address of ['/sign-in', '/sign-up', '/forgot-password', '/']) {
    await page.goto(address);
    await page.waitForURL('**/reception');
  }
});

test('signing in by keyboard alone, in reading order', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeFocused();
  await captchaReady(page);
  const order = [
    page.getByRole('button', { name: 'Continue with Google' }),
    emailBox(page),
    passwordBox(page),
    page.getByRole('button', { name: 'Show password' }),
    page.getByRole('link', { name: 'Forgot password?' }),
    page.getByRole('button', { name: 'Stand-in check' }),
    signInButton(page),
  ];
  for (const next of order) {
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    if (next === order[1]) await page.keyboard.type('customer@casa-test.invalid');
    if (next === order[2]) await page.keyboard.type(PASSWORD);
  }
  await page.keyboard.press('Enter');
  await page.waitForURL('**/my-appointments');
});

test('the skip link is first and goes to the main content', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Pause movement' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});
