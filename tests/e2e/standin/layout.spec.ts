import type { Page } from '@playwright/test';
import { expect, person, signIn, test } from './stand-ins.ts';

const WIDTHS = [320, 360, 768, 1280];

async function expectNoSidewaysScroll(page: Page, where: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, `${where} at ${width} px`).toBe(0);
  }
}

test('signed-out screens fit every width', async ({ page }) => {
  for (const address of ['/sign-in', '/sign-up', '/check-email', '/forgot-password', '/admin', '/x']) {
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expectNoSidewaysScroll(page, address);
  }
});

test('sign-up with every message showing fits every width', async ({ page }) => {
  await page.goto('/sign-up');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expectNoSidewaysScroll(page, 'sign-up with errors');
});

test('signed-in screens fit every width, with a very long name', async ({ page, world }) => {
  const account = world.add(
    person('customer', { name: 'Maria Concepcion de los Santos Villanueva-Macapagal' }),
  );
  await signIn(page, account);
  for (const address of ['/my-appointments', '/admin', '/x']) {
    await page.goto(address);
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expectNoSidewaysScroll(page, address);
  }
});

const playState = (page: Page) =>
  page
    .getByRole('banner')
    .locator('[aria-hidden] > div')
    .first()
    .evaluate((photo) => getComputedStyle(photo).animationPlayState);

test('movement can be paused, and stays paused across signed-out screens', async ({ page }) => {
  await page.goto('/sign-in');
  expect(await playState(page)).toBe('running');
  await page.getByRole('button', { name: 'Pause movement' }).click();
  await expect(page.getByRole('button', { name: 'Play movement' })).toBeFocused();
  expect(await playState(page)).toBe('paused');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByRole('button', { name: 'Play movement' })).toBeVisible();
  expect(await playState(page)).toBe('paused');
});

test('movement stops while the tab is hidden', async ({ page }) => {
  await page.goto('/sign-in');
  expect(await playState(page)).toBe('running');
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await hide(true);
  await expect.poll(() => playState(page)).toBe('paused');
  await hide(false);
  await expect.poll(() => playState(page)).toBe('running');
});

test('with reduced motion the photo is still and there is no button', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/sign-in');
  await expect(page.getByRole('button', { name: /movement/ })).toBeHidden();
  const name = await page
    .getByRole('banner')
    .locator('[aria-hidden] > div')
    .first()
    .evaluate((photo) => getComputedStyle(photo).animationName);
  expect(name).toBe('none');
});

test('AC-54 the email link screens fit every width', async ({ page, world }) => {
  for (const address of [
    world.confirmLink('a@casa-test.invalid'),
    '/confirm-email',
    world.resetLink('a@casa-test.invalid'),
    '/reset-password',
  ]) {
    // A change after "#" alone would not load the page again.
    await page.goto('about:blank');
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expectNoSidewaysScroll(page, address);
  }
});

test('AC-54 the email link screens fit every width with messages showing', async ({
  page,
  world,
}) => {
  await page.goto(world.confirmLink('a@casa-test.invalid'));
  await page.getByLabel('Email', { exact: true }).fill('a@casa-test.invalid');
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await expect(page.getByRole('button', { name: 'Stand-in check' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expectNoSidewaysScroll(page, 'confirm, wrong details');
  await page.goto(world.resetLink('a@casa-test.invalid'));
  await page.getByRole('button', { name: 'Save password' }).click();
  await expectNoSidewaysScroll(page, 'reset with errors');
});
