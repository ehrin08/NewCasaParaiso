import type { Page } from '@playwright/test';
import { asAdmin, box, button, link, openHours, TITLE } from './hours-helpers.ts';
import { expect, heading, person, signIn, test } from './stand-ins.ts';

const DESKTOP = { width: 1280, height: 900 };
const PHONE = { width: 360, height: 800 };
const menu = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const ADDRESSES = ['/admin/hours', '/admin/hours/usual', '/admin/hours/new'];

for (const role of ['receptionist', 'therapist', 'customer'] as const) {
  test(`AC-4 AC-5 AC-6 AC-10 ${role} gets no link, 403 and no data`, async ({ page, world }) => {
    await signIn(page, person(role));
    await expect(menu(page).getByRole('link')).toHaveCount(1);
    await expect(menu(page).getByRole('button')).toHaveCount(0);
    for (const address of ADDRESSES) {
      await page.goto(address);
      await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
      await expect(link(page, 'Opening hours')).toHaveCount(0);
      await expect(page.getByText('Usual hours')).toHaveCount(0);
      await expect(page.getByRole('textbox')).toHaveCount(0);
    }
    expect(world.hours.reads).toEqual([]);
    expect(world.hours.saves).toEqual([]);
  });
}

test('AC-7 signed out, every address shows 401 and asks nothing', async ({ page, world }) => {
  for (const address of ADDRESSES) {
    await page.goto(address);
    await expect(heading(page, 'Please sign in.')).toBeVisible();
  }
  expect(world.apiCalls).toEqual([]);
});

test('AC-8 an account switched off meanwhile saves nothing', async ({ page, world }) => {
  await asAdmin(page);
  await page.goto('/admin/hours/usual');
  await expect(box(page, 'Opening time')).toBeVisible();
  await box(page, 'Opening time').selectOption('15:00');
  world.accounts.get('admin@casa-test.invalid')!.status = 'inactive';
  await button(page, 'Save').click();
  await expect(page.getByText('This account is inactive.')).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(world.hours.usual.version).toBe(1);
});

for (const role of ['super_admin', 'admin'] as const) {
  test(`AC-3 AC-10 ${role} opens Opening hours from the menu`, async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await signIn(page, person(role));
    await expect(menu(page).getByRole('link')).toHaveText(['Today', 'Services', 'Opening hours']);
    await expect(menu(page).getByRole('button')).toHaveCount(0);
    await menu(page).getByRole('link', { name: 'Opening hours' }).click();
    await expect(heading(page, 'Opening hours')).toBeFocused();
    await expect(page).toHaveTitle(`Opening hours | ${TITLE}`);
    const current = menu(page).locator('[aria-current="page"]');
    await expect(current).toHaveText('Opening hours');
    await link(page, 'Change usual hours').click();
    await expect(heading(page, 'Change usual hours')).toBeFocused();
    await expect(current).toHaveText('Opening hours');
    // The page being shown: chosen again, its heading takes focus.
    await menu(page).getByRole('link', { name: 'Opening hours' }).click();
    await expect(heading(page, 'Opening hours')).toBeFocused();
  });
}

test('AC-33 the links are a row of their own from 768 px, in Tab order', async ({ page }) => {
  for (const width of [768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    if (width === 768) await asAdmin(page);
    await openHours(page);
    const out = (await button(page, 'Sign out').boundingBox())!;
    const first = (await menu(page).getByRole('link', { name: 'Today' }).boundingBox())!;
    expect(first.y).toBeGreaterThanOrEqual(out.y + out.height);
    expect(first.height).toBeGreaterThanOrEqual(44);
  }
  // Skip link, Sign out, menu, then the page.
  await page.reload();
  await expect(page.getByRole('table', { name: /^Opening hours, / })).toBeVisible();
  await heading(page, 'Opening hours').focus();
  await page.keyboard.press('Shift+Tab');
  await expect(menu(page).getByRole('link', { name: 'Opening hours' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Sign out')).toBeFocused();
});

test.describe('the phone menu', () => {
  test.use({ viewport: PHONE });

  test('AC-33 opens, closes and is out of the Tab order while closed', async ({ page }) => {
    await asAdmin(page);
    await openHours(page);
    const toggle = menu(page).getByRole('button', { name: 'Menu' });
    const list = menu(page).locator('ul');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toHaveAttribute('aria-controls', (await list.getAttribute('id'))!);
    expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(list).toBeHidden();
    await expect(list).toHaveAttribute('hidden', '');
    await toggle.focus();
    await page.keyboard.press('Tab');
    await expect(link(page, 'Add change').first()).toBeFocused();

    const before = (await heading(page, 'Opening hours').boundingBox())!.y;
    await toggle.click();
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // It pushes the page down.
    expect((await heading(page, 'Opening hours').boundingBox())!.y).toBeGreaterThan(before);
    const boxes = await Promise.all(
      (await list.getByRole('link').all()).map(async (one) => (await one.boundingBox())!),
    );
    expect(boxes).toHaveLength(3);
    for (const one of boxes) {
      expect(one.height).toBeGreaterThanOrEqual(44);
      expect(one.width).toBe(boxes[0]!.width);
    }
    expect(boxes[1]!.y - (boxes[0]!.y + boxes[0]!.height)).toBeCloseTo(4, 0);
    await page.keyboard.press('Tab');
    await expect(link(page, 'Today')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(toggle).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(list).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await page.keyboard.press('Space');
    await page.keyboard.press('Space');
    await expect(list).toBeHidden();
    await expect(toggle).toBeFocused();

    // Escape elsewhere does nothing to the menu, and nor does pressing elsewhere.
    await toggle.click();
    await heading(page, 'Opening hours').click();
    await page.keyboard.press('Escape');
    await expect(list).toBeVisible();
  });

  test('AC-33 closes on choosing a page, on Back and on widening', async ({ page }) => {
    await asAdmin(page);
    await openHours(page);
    const toggle = button(page, 'Menu');
    await toggle.click();
    await menu(page).getByRole('link', { name: 'Services' }).click();
    await expect(heading(page, 'Services')).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // The current page, chosen again.
    await toggle.click();
    await menu(page).getByRole('link', { name: 'Services' }).click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(heading(page, 'Services')).toBeFocused();
    await toggle.click();
    await page.goBack();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await page.setViewportSize({ width: 768, height: 800 });
    await expect(toggle).toHaveCount(0);
    await expect(menu(page).getByRole('link')).toHaveCount(3);
    await page.setViewportSize(PHONE);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
