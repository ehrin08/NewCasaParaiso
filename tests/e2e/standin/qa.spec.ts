// Bugs found in QA.

import type { Locator, Page } from '@playwright/test';
import {
  captchaReady,
  emailBox,
  expect,
  googleButton,
  heading,
  passwordBox,
  person,
  signIn,
  signInButton,
  test,
} from './stand-ins.ts';

const BAD_EMAIL = 'Enter a valid email address.';

/** A real press with the mouse: down and up at the same place on the screen. */
async function press(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
}

const nameBox = (page: Page) => page.getByLabel('Name', { exact: true });

/** Leaves the last field of a form wrong and focused, so that leaving it adds a message. */
const FORMS = {
  '/sign-in': async (page: Page) => {
    await emailBox(page).fill('abc');
  },
  '/sign-up': async (page: Page) => {
    await passwordBox(page).fill('long-enough-1');
    await page.getByLabel('Confirm password', { exact: true }).fill('different-one');
  },
  '/forgot-password': async (page: Page) => {
    await emailBox(page).fill('abc');
  },
};

test.describe('B1 the first press is not lost when a message appears', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  for (const [from, link, to] of [
    ['/sign-in', 'Forgot password?', '/forgot-password'],
    ['/sign-in', 'Create an account', '/sign-up'],
    ['/sign-up', 'Sign in', '/sign-in'],
    ['/forgot-password', 'Back to sign in', '/sign-in'],
  ] as const) {
    test(`a mouse press on "${link}" from ${from}`, async ({ page }) => {
      await page.goto(from);
      await captchaReady(page);
      await FORMS[from](page);
      await press(page, page.getByRole('link', { name: link }));
      await expect(page).toHaveURL(new RegExp(`${to}$`));
    });
  }

  for (const [from, button, first] of [
    ['/sign-in', 'Sign in', 'Email'],
    ['/sign-up', 'Create account', 'Name'],
    ['/forgot-password', 'Send reset link', 'Email'],
  ] as const) {
    test(`a mouse press on "${button}"`, async ({ page }) => {
      await page.goto(from);
      await captchaReady(page);
      await FORMS[from](page);
      await press(page, page.getByRole('button', { name: button, exact: true }));
      // Submitting focuses the first wrong field.
      await expect(page.getByLabel(first, { exact: true })).toBeFocused();
      await expect(page.getByLabel(first, { exact: true })).toHaveAttribute('aria-invalid', 'true');
    });
  }

  test('the message appears once the press has finished', async ({ page }) => {
    await page.goto('/sign-in');
    await emailBox(page).fill('abc');
    const box = (await signInButton(page).boundingBox())!;
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await expect(emailBox(page)).not.toBeFocused();
    await expect(page.getByText(BAD_EMAIL)).toHaveCount(0);
    // Released somewhere else, so there is no click.
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expect(page.getByText(BAD_EMAIL)).toBeVisible();
  });

  test('pressing Google shows no new message', async ({ page, world }) => {
    world.google = 'stay';
    await page.goto('/sign-up');
    await nameBox(page).fill('Ana');
    await emailBox(page).fill('abc');
    await press(page, googleButton(page));
    await expect(page.getByRole('button', { name: 'Opening Google...' })).toBeVisible();
    await page.waitForTimeout(700);
    await expect(page.getByText(BAD_EMAIL)).toHaveCount(0);
  });

  test.describe('by touch', () => {
    test.use({ hasTouch: true, isMobile: true });

    test('a tap on a link', async ({ page }) => {
      await page.goto('/sign-in');
      await captchaReady(page);
      await emailBox(page).tap();
      await emailBox(page).fill('abc');
      await page.getByRole('link', { name: 'Forgot password?' }).tap();
      await expect(page).toHaveURL(/\/forgot-password$/);
    });

    test('a tap on a submit button', async ({ page }) => {
      await page.goto('/sign-up');
      await captchaReady(page);
      await FORMS['/sign-up'](page);
      await page.getByRole('button', { name: 'Create account' }).tap();
      await expect(nameBox(page)).toBeFocused();
    });
  });
});

test('B2 the wait before another reset email survives leaving the screen', async ({
  page,
  world,
}) => {
  await page.clock.install();
  await page.goto('/forgot-password');
  await captchaReady(page);
  await emailBox(page).fill('ana@casa-test.invalid');
  const send = page.getByRole('button', { name: 'Send reset link' });
  await send.click();
  await expect(page.getByText(/You can send again in \d+ seconds\./)).toBeVisible();

  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page.getByText(/You can send again in \d+ seconds\./)).toBeVisible();
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await emailBox(page).fill('ana@casa-test.invalid');
  await captchaReady(page);
  await send.click({ force: true });
  expect(world.calls('recover')).toHaveLength(1);
  await page.clock.fastForward('01:01');
  await expect(send).not.toHaveAttribute('aria-disabled');
});

test('B2 the same for Send it again', async ({ page }) => {
  await page.goto('/check-email');
  await captchaReady(page);
  await emailBox(page).fill('ana@casa-test.invalid');
  const send = page.getByRole('button', { name: 'Send it again' });
  await send.click();
  await expect(page.getByText(/You can send again in \d+ seconds\./)).toBeVisible();
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await page.goBack();
  await expect(page.getByText(/You can send again in \d+ seconds\./)).toBeVisible();
  await expect(send).toHaveAttribute('aria-disabled', 'true');
});

test('B3 Back to Forgot password shows an empty field', async ({ page }) => {
  await page.goto('/sign-in');
  await emailBox(page).fill('ana@casa-test.invalid');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(emailBox(page)).toHaveValue('ana@casa-test.invalid');
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await page.goBack();
  await expect(heading(page, 'Reset your password')).toBeVisible();
  await expect(emailBox(page)).toHaveValue('');
});

test('B3 Back to Check your email forgets the address', async ({ page }) => {
  await page.goto('/sign-up');
  await nameBox(page).fill('Ana Reyes');
  await emailBox(page).fill('ana@casa-test.invalid');
  await passwordBox(page).fill('long-enough-1');
  await page.getByLabel('Confirm password', { exact: true }).fill('long-enough-1');
  await captchaReady(page);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('we sent a link to ana@casa-test.invalid')).toBeVisible();

  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await page.goBack();
  await expect(page.getByText('Enter your email to send the verification link again.')).toBeVisible();
  await expect(emailBox(page)).toHaveValue('');
  await expect(page.getByText('ana@casa-test.invalid')).toHaveCount(0);
});

const LONG = 'Maria Concepcion de los Santos Villanueva-Macapagal Dimaculangan';

for (const role of ['customer', 'receptionist', 'super_admin', 'therapist'] as const) {
  test(`B4 one row from 768 px with a very long name, ${role}`, async ({ page, world }) => {
    await signIn(page, world.add(person(role, { name: LONG })));
    for (const width of [768, 800, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const bar = page.getByRole('banner');
      // Three or more links have a row of their own (opening hours screen spec, 1.2).
      const sameRow = role === 'super_admin' ? [] : [bar.getByRole('navigation')];
      const boxes = await Promise.all(
        [
          bar.getByText('Casa Paraiso Body and Wellness Spa'),
          ...sameRow,
          bar.getByText(LONG, { exact: true }),
          bar.getByRole('button', { name: 'Sign out' }),
        ].map(async (part) => (await part.boundingBox())!),
      );
      const lowestTop = Math.max(...boxes.map((box) => box.y));
      const highestBottom = Math.min(...boxes.map((box) => box.y + box.height));
      expect(lowestTop, `one row at ${width} px`).toBeLessThan(highestBottom);
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(extra, `sideways scrolling at ${width} px`).toBe(0);
    }
    await page.setViewportSize({ width: 768, height: 800 });
    const name = page.getByRole('banner').getByText(LONG, { exact: true });
    await expect(name).toHaveCSS('text-overflow', 'ellipsis');
    expect(await name.evaluate((b) => b.scrollWidth > b.clientWidth)).toBe(true);
  });
}
