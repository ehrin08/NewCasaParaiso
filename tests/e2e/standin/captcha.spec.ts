import {
  captchaReady,
  emailBox,
  expect,
  passwordBox,
  PASSWORD,
  signInButton,
  test,
} from './stand-ins.ts';

const fill = async (page: Parameters<typeof emailBox>[0]) => {
  await emailBox(page).fill('customer@casa-test.invalid');
  await passwordBox(page).fill(PASSWORD);
};

test('AC-24 sign in sends the token, and a new one each time', async ({ page, world }) => {
  await page.goto('/sign-in');
  await captchaReady(page);
  await emailBox(page).fill('customer@casa-test.invalid');
  await passwordBox(page).fill('wrong-password');
  await signInButton(page).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await passwordBox(page).fill('wrong-password');
  await signInButton(page).click();
  await expect.poll(() => world.calls('password').length).toBe(2);
  const tokens = world.calls('password').map(
    (entry) => (entry.body.gotrue_meta_security as { captcha_token: string }).captcha_token,
  );
  expect(tokens[0]).toMatch(/^token-/);
  expect(tokens[1]).not.toBe(tokens[0]);
});

test('without a token nothing is sent and the check is pointed out', async ({ page, world }) => {
  world.captcha = 'manual';
  await page.goto('/sign-in');
  await captchaReady(page);
  await fill(page);
  await signInButton(page).click();
  await expect(page.getByText('Complete the security check, then submit again.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Security check' })).toBeFocused();
  expect(world.authCalls).toEqual([]);

  await page.getByRole('button', { name: 'Stand-in check' }).click();
  await expect(page.getByText('Complete the security check, then submit again.')).toHaveCount(0);
});

test('an expired token says so', async ({ page, world }) => {
  world.captcha = 'manual';
  await page.goto('/sign-in');
  await captchaReady(page);
  await page.getByRole('button', { name: 'Stand-in check' }).click();
  await page.evaluate(() =>
    (window as unknown as { standinCaptcha: { expire(): void } }).standinCaptcha.expire(),
  );
  await expect(page.getByText('The security check expired. Please complete it again.')).toBeVisible();
});

test('a check that cannot load offers Try again, and the fields keep their values', async ({
  page,
  world,
}) => {
  world.captcha = 'blocked';
  await page.goto('/sign-in');
  await fill(page);
  await expect(page.getByRole('alert')).toContainText(
    'The security check could not load. Check your connection or content blocker, then try again.',
  );
  world.captcha = 'auto';
  await page.getByRole('button', { name: 'Try again' }).click();
  await captchaReady(page);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(passwordBox(page)).toHaveValue(PASSWORD);
});

test('shows that it is loading while the script has not arrived', async ({ page, context }) => {
  await context.route('https://challenges.cloudflare.com/**', () => new Promise(() => {}));
  await page.goto('/sign-in');
  await expect(page.getByText('Loading security check...')).toBeVisible();
});
