// Sign-in as the five roles and as the accounts that are refused, through the real
// Turnstile widget with its test key (AC-5, 19 to 22, 39, 41, 60).
import { randomPassword, sharedEmail } from '../../scripts/lib/accounts.ts';
import { testAccountPassword } from '../../scripts/lib/test-password.ts';
import type { Home } from '../../shared/api.ts';
import { HOMES } from '../../shared/roles.ts';
import {
  alertWith,
  expect,
  heading,
  nothingStored,
  signInForm,
  signOutButton,
  test,
} from './browser.ts';

const WRONG = 'The email or password is not correct.';
const INACTIVE = 'This account is inactive. Please contact an administrator.';

const HEADINGS: Record<Home, string> = {
  admin: 'Today at Casa Paraiso',
  reception: 'Reception Today',
  therapist: 'Your day',
  appointments: 'A little time for yourself.',
};

const ROLES: [account: string, home: Home, another: Home][] = [
  ['owner', 'admin', 'therapist'],
  ['admin', 'admin', 'reception'],
  ['reception', 'reception', 'admin'],
  ['therapist', 'therapist', 'appointments'],
  ['customer', 'appointments', 'admin'],
];

for (const [account, home, another] of ROLES) {
  test(`${account} signs in, stays after a reload, and is refused another home`, async ({
    page,
  }) => {
    const widget = page.waitForRequest('https://challenges.cloudflare.com/turnstile/**');
    await page.goto('/sign-in');
    await widget;
    const sent = page.waitForRequest('**/auth/v1/token?grant_type=password');
    await signInForm(page, sharedEmail(account), testAccountPassword(), signOutButton(page));
    // The widget's token went with the password. A boolean, so that neither is printed.
    const body = (await sent).postDataJSON() as {
      gotrue_meta_security?: { captcha_token?: string };
    };
    expect(!!body.gotrue_meta_security?.captcha_token).toBe(true);

    await page.waitForURL(`**${HOMES[home].path}`);
    await expect(heading(page, HEADINGS[home])).toBeVisible();

    const answered = page.waitForResponse(`**/api/home/${home}`);
    await page.reload();
    const answer = await answered;
    expect(answer.status()).toBe(200);
    expect(answer.headers()['cache-control']).toBe('private, no-store');
    await expect(heading(page, HEADINGS[home])).toBeVisible();

    const refused = page.waitForResponse(`**/api/home/${another}`);
    await page.goto(HOMES[another].path);
    expect((await refused).status()).toBe(403);
    await expect(heading(page, 'You do not have access to this page.')).toBeVisible();

    // Ends the session on the server too, so none is left behind.
    await page.goto(HOMES[home].path);
    const ended = page.waitForResponse('**/auth/v1/logout**');
    await signOutButton(page).click();
    await ended;
    await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
    expect(await nothingStored(page)).toBe(true);
  });
}

test('AC-20 a wrong password is refused', async ({ page }) => {
  await page.goto('/sign-in');
  await signInForm(page, sharedEmail('customer'), randomPassword(), alertWith(page, WRONG));
  await expect(alertWith(page, WRONG)).toBeVisible();
  expect(await nothingStored(page)).toBe(true);
});

test('AC-22 an inactive account is refused with its message, and nothing is kept', async ({
  page,
}) => {
  await page.goto('/sign-in');
  await signInForm(page, sharedEmail('inactive'), testAccountPassword(), alertWith(page, INACTIVE));
  await expect(alertWith(page, INACTIVE)).toBeVisible();
  expect(await nothingStored(page)).toBe(true);
  await page.goto('/my-appointments');
  await expect(heading(page, 'Please sign in.')).toBeVisible();
});

test('AC-21 an unverified account goes to Check your email, with no session', async ({ page }) => {
  await page.goto('/sign-in');
  const checkEmail = heading(page, 'Check your email');
  await signInForm(page, sharedEmail('unverified'), testAccountPassword(), checkEmail);
  await expect(checkEmail).toBeVisible();
  // "Send it again" is on this screen. It is never pressed: it would send a real email.
  expect(await nothingStored(page)).toBe(true);
});
