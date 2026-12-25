// The two email links, made with the admin API so that nothing is sent (AC-13, 25 to 27,
// 31). Each test has its own made-up account.
import type { Locator, Page } from '@playwright/test';
import { randomPassword } from '../../scripts/lib/accounts.ts';
import { Failed } from '../../scripts/lib/safe.ts';
import { reach } from './casa-test.ts';
import {
  type Accounts,
  alertWith,
  captchaReady,
  emailBox,
  expect,
  fillSecret,
  heading,
  nothingStored,
  openLink,
  passwordBox,
  signInForm,
  signOutButton,
  submit,
  test,
} from './browser.ts';

const WRONG = 'The email or password is not correct.';
const HOME = 'A little time for yourself.';

/** What the database holds for the account. Compared here, and only booleans asserted. */
async function stored({ db }: Accounts, email: string) {
  const { rows } = await reach('reading the account', () =>
    db.query(
      'select encrypted_password, email_confirmed_at is not null as verified from auth.users where lower(email) = $1',
      [email],
    ),
  );
  if (rows.length !== 1) throw new Failed('The account was not found.');
  return { hash: String(rows[0].encrypted_password), verified: rows[0].verified === true };
}

async function savePassword(page: Page, password: string, done: Locator) {
  await submit(page, done, async () => {
    await fillSecret(page.getByLabel('New password', { exact: true }), password);
    await fillSecret(page.getByLabel('Confirm new password', { exact: true }), password);
    await page.getByRole('button', { name: 'Save password' }).click();
  });
}

/** Makes the browser's access token count as old, so that the app has to renew it. */
const ageSession = (page: Page) =>
  page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('casa.auth')!) as { expires_at: number };
    // Not 0, which the sign-in library reads as "no expiry".
    session.expires_at = 1;
    localStorage.setItem('casa.auth', JSON.stringify(session));
  });

test('AC-25 to 27, 31 a reset saves once and signs the other browser out', async ({
  page,
  browser,
  baseURL,
  watch,
  accounts,
}) => {
  const account = await accounts.customer();
  const password = randomPassword();

  const elsewhere = await browser.newContext({ baseURL });
  await watch.attach(elsewhere);
  const other = await elsewhere.newPage();
  await other.goto('/sign-in');
  await signInForm(other, account.email, account.password, signOutButton(other));
  // Before the reset it can renew, so a refusal afterwards is the reset's doing.
  await ageSession(other);
  const renewed = other.waitForResponse('**/auth/v1/token?grant_type=refresh_token');
  await other.reload();
  expect((await renewed).status()).toBe(200);
  await expect(signOutButton(other)).toBeVisible();

  const link = await reach('making a reset link', () =>
    accounts.admin.auth.admin.generateLink({ type: 'recovery', email: account.email }),
  );
  const token = `#token_hash=${link.data.properties!.hashed_token}`;

  await openLink(page, '/reset-password', token);
  await savePassword(page, password, page.getByText('Password updated.'));
  await expect(page.getByText('Password updated.')).toBeVisible();
  await page.waitForURL('**/my-appointments');
  await expect(heading(page, HOME)).toBeVisible();

  await ageSession(other);
  await other.reload();
  await expect(other.getByText('Your session has ended. Please sign in again.')).toBeVisible();
  expect(await nothingStored(other)).toBe(true);
  await elsewhere.close();

  // The used link: it saves nothing.
  const before = await stored(accounts, account.email);
  await page.goto('/sign-in');
  await openLink(page, '/reset-password', token);
  const dead = heading(page, 'Link not valid');
  await savePassword(page, randomPassword(), dead);
  await expect(dead).toBeVisible();
  expect((await stored(accounts, account.email)).hash === before.hash).toBe(true);

  await page.goto('/my-appointments');
  await signOutButton(page).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await signInForm(page, account.email, account.password, alertWith(page, WRONG));
  await expect(alertWith(page, WRONG)).toBeVisible();
  await signInForm(page, account.email, password, signOutButton(page));
  await expect(heading(page, HOME)).toBeVisible();
});

test('AC-13 a confirm link is used only with the right password', async ({ page, accounts }) => {
  const password = randomPassword();
  // A new address each try: a dropped answer may still have made the account.
  let email = '';
  const link = await reach('making a confirm link', () => {
    email = accounts.email();
    return accounts.admin.auth.admin.generateLink({
      type: 'signup',
      email,
      password,
      options: { data: { name: 'Test Person' } },
    });
  });

  await openLink(page, '/confirm-email', `#token=${link.data.properties!.email_otp}`);
  await expect(heading(page, 'Confirm your email')).toBeVisible();
  // Opening it changes nothing.
  expect((await stored(accounts, email)).verified).toBe(false);

  const confirm = (typed: string, done: Locator) =>
    submit(page, done, async () => {
      await emailBox(page).fill(email);
      await fillSecret(passwordBox(page), typed);
      await captchaReady(page);
      await page.getByRole('button', { name: 'Confirm email', exact: true }).click();
    });

  await confirm(randomPassword(), alertWith(page, WRONG));
  await expect(alertWith(page, WRONG)).toBeVisible();
  expect((await stored(accounts, email)).verified).toBe(false);
  expect(await nothingStored(page)).toBe(true);

  // The same link still works, so the wrong password did not use it up.
  await confirm(password, signOutButton(page));
  await page.waitForURL('**/my-appointments');
  await expect(heading(page, HOME)).toBeVisible();
  expect((await stored(accounts, email)).verified).toBe(true);
});
