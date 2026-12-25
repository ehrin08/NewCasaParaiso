import type { Page } from '@playwright/test';
import {
  captchaReady,
  emailBox,
  expect,
  expectNoSession,
  heading,
  kept,
  passwordBox,
  test,
} from './stand-ins.ts';

const nameBox = (page: Page) => page.getByLabel('Name', { exact: true });
const phoneBox = (page: Page) => page.getByLabel('Phone (optional)');
const confirmBox = (page: Page) => page.getByLabel('Confirm password', { exact: true });
const create = (page: Page) => page.getByRole('button', { name: 'Create account' });

async function fill(page: Page, email = 'ana@casa-test.invalid') {
  await nameBox(page).fill('Ana Reyes');
  await emailBox(page).fill(email);
  await phoneBox(page).fill('0917 000 0000');
  await passwordBox(page).fill('long-enough-1');
  await confirmBox(page).fill('long-enough-1');
  await captchaReady(page);
}

test('AC-11 each empty or wrong field has its message', async ({ page, world }) => {
  await page.goto('/sign-up');
  await expect(heading(page, 'Create your spa account')).toBeFocused();
  await expect(page).toHaveTitle('Sign up | Casa Paraiso Body and Wellness Spa');

  await create(page).click();
  await expect(nameBox(page)).toBeFocused();
  await expect(nameBox(page)).toHaveAccessibleDescription('Enter your name.');
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter your email.');
  await expect(phoneBox(page)).not.toHaveAttribute('aria-invalid');
  await expect(passwordBox(page)).toHaveAccessibleDescription(
    'At least 8 characters. Enter a password.',
  );
  await expect(confirmBox(page)).toHaveAccessibleDescription('Enter the password again.');

  await nameBox(page).fill('a'.repeat(256));
  await expect(nameBox(page)).toHaveAccessibleDescription('Use 255 characters or fewer.');
  await expect(nameBox(page)).toHaveValue('a'.repeat(256));
  await emailBox(page).fill('not-an-email');
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter a valid email address.');
  await phoneBox(page).fill('1'.repeat(31));
  await phoneBox(page).blur();
  await expect(phoneBox(page)).toHaveAccessibleDescription('Use 30 characters or fewer.');
  await passwordBox(page).fill('short');
  await expect(passwordBox(page)).toHaveAccessibleDescription(
    'At least 8 characters. Use at least 8 characters.',
  );
  await passwordBox(page).fill('é'.repeat(37));
  await expect(passwordBox(page)).toHaveAccessibleDescription(
    'At least 8 characters. This password is too long. Use a shorter one.',
  );
  await confirmBox(page).fill('different');
  await expect(confirmBox(page)).toHaveAccessibleDescription('The passwords do not match.');
  expect(world.authCalls).toEqual([]);
});

test('AC-11 name, email and phone stay after a failure', async ({ page, world }) => {
  world.authFaults.signup = 'offline';
  await page.goto('/sign-up');
  await fill(page);
  await create(page).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('This service is not available right now.');
  await expect(alert).toBeFocused();
  await expect(nameBox(page)).toHaveValue('Ana Reyes');
  await expect(emailBox(page)).toHaveValue('ana@casa-test.invalid');
  await expect(phoneBox(page)).toHaveValue('0917 000 0000');
});

test('a sign-up goes to Check your email, and sends the trimmed details with a token', async ({
  page,
  world,
}) => {
  await page.goto('/sign-up');
  await fill(page, '  Ana@Casa-Test.invalid ');
  await create(page).click();
  await expect(heading(page, 'Check your email')).toBeFocused();
  await expect(
    page.getByText(
      'If your account needs to be verified, we sent a link to ana@casa-test.invalid. Open it within 60 minutes.',
    ),
  ).toBeVisible();
  const [sent] = world.calls('signup');
  expect(sent!.body).toMatchObject({
    email: 'ana@casa-test.invalid',
    data: { name: 'Ana Reyes', phone: '0917 000 0000' },
  });
  expect(JSON.stringify(sent!.body.gotrue_meta_security)).toContain('token-');
  await expectNoSession(page);
  const everything = await kept(page);
  expect(everything).not.toContain('ana@');
  expect(everything).not.toContain('long-enough-1');

  // A reload forgets the address: variant C.
  await page.reload();
  await expect(page.getByText('Enter your email to send the verification link again.')).toBeVisible();
});

for (const [name, fault] of [
  ['AC-16 an email already in use', { status: 422, code: 'user_already_exists' }],
  ['AC-16 the email sending limit', { status: 429, code: 'over_email_send_rate_limit' }],
] as const) {
  test(`${name} looks like any sign-up`, async ({ page, world }) => {
    world.authFaults.signup = fault;
    await page.goto('/sign-up');
    await fill(page);
    await create(page).click();
    await expect(heading(page, 'Check your email')).toBeVisible();
    await expect(page.getByText('we sent a link to ana@casa-test.invalid')).toBeVisible();
  });
}

test('AC-24 the request limit', async ({ page, world }) => {
  world.authFaults.signup = { status: 429, code: 'over_request_rate_limit' };
  await page.goto('/sign-up');
  await fill(page);
  await create(page).click();
  await expect(page.getByRole('alert')).toContainText('Too many requests were sent.');
  await expect(page.getByText('SECRET-PROVIDER-TEXT')).toHaveCount(0);
});

test('a refusal of one field is shown on that field', async ({ page, world }) => {
  world.authFaults.signup = { status: 422, code: 'weak_password' };
  await page.goto('/sign-up');
  await fill(page);
  await create(page).click();
  await expect(passwordBox(page)).toBeFocused();
  await expect(passwordBox(page)).toHaveAccessibleDescription(
    'At least 8 characters. This password is not accepted. Choose a different one.',
  );

  world.authFaults.signup = { status: 400, code: 'email_address_invalid' };
  await captchaReady(page);
  await create(page).click();
  await expect(emailBox(page)).toBeFocused();
  await expect(emailBox(page)).toHaveAccessibleDescription('Enter a valid email address.');
});
