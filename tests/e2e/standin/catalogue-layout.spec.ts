import type { Page } from '@playwright/test';
import { service } from './catalogue-data.ts';
import { asAdmin, box, button, DESKTOP, link, openServices, row, save } from './catalogue-helpers.ts';
import { expect, heading, test } from './stand-ins.ts';

test.use({ viewport: DESKTOP });

const WIDTHS = [320, 360, 640, 768, 1024, 1280];
const LONG = 'Maria Concepcion de los Santos Villanueva Macapagal Restorative Ritual';

async function expectFits(page: Page, where: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    // Polled: the table becomes cards a moment after the width changes.
    await expect
      .poll(
        () =>
          page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        { message: `${where} at ${width} px` },
      )
      .toBe(0);
    // Every control is big enough to press. A tick box counts with its label.
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('main a, main button, main input, main select, main textarea')]
        .map((one) => (one.matches('[type=checkbox], [type=radio]') ? one.closest('label')! : one))
        .filter((one) => one.getBoundingClientRect().height < 44)
        .map((one) => one.outerHTML.slice(0, 80)),
    );
    expect(small, `${where} at ${width} px`).toEqual([]);
  }
}

test('C-34 lists, forms and dialogs fit every width, with very long names', async ({
  page,
  world,
}) => {
  world.catalogue.services.push(
    service(30, LONG, { includedAddonIds: [1, 2, 3], description: 'word '.repeat(80) }),
    service(31, 'x'.repeat(120), { priceCentavos: 9_999_999_999 }),
    ...Array.from({ length: 14 }, (_, n) => service(40 + n, `Filler ${n}`)),
  );
  await asAdmin(page);
  await openServices(page);
  await expectFits(page, 'services list, first page with the pager');
  await openServices(page, '?search=Restorative');
  await expectFits(page, 'a very long name');
  await openServices(page, '?search=xxx');
  await expectFits(page, 'a name with no spaces');
  await openServices(page, '?search=Restorative');
  await button(page, `Switch off ${LONG}`).click();
  await expectFits(page, 'switch off dialog');
  await page.keyboard.press('Escape');
  await page.goto('/admin/services/add-ons');
  await expect(row(page, 'Ventosa')).toBeVisible();
  await expectFits(page, 'add-ons list');
  await page.goto('/admin/services/new');
  await page.getByRole('radio', { name: 'Massage' }).check();
  await save(page).click();
  await expectFits(page, 'add service with messages');
  await page.goto('/admin/services/add-ons/edit/vip-room');
  await expect(box(page, 'Name')).toBeVisible();
  await expectFits(page, 'edit add-on');
});

/** Tabs forward until `target` has focus. */
async function tabTo(page: Page, target: ReturnType<typeof box>) {
  for (let presses = 0; presses < 60; presses++) {
    if (await target.evaluate((one) => one === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached it.');
}

test('C-34 a service can be added, edited and switched by keyboard only', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openServices(page);
  await expect(heading(page, 'Services')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(link(page, 'Add service')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(box(page, 'Search by name')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Add a service')).toBeFocused();

  await tabTo(page, page.getByRole('radio', { name: 'Massage' }));
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Nails' })).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await tabTo(page, box(page, 'Name'));
  await page.keyboard.type('Keys only');
  await tabTo(page, box(page, 'Description (optional)'));
  await page.keyboard.type('One');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Two');
  await tabTo(page, box(page, 'Price in pesos'));
  await page.keyboard.type('100');
  await tabTo(page, page.getByRole('checkbox', { name: 'Ventosa (₱200.00)' }));
  await page.keyboard.press('Space');
  await tabTo(page, box(page, 'Length in minutes'));
  await page.keyboard.type('45');
  await tabTo(page, save(page));
  await page.keyboard.press('Enter');
  await expect(link(page, 'Edit Keys only')).toBeFocused();
  expect(world.catalogue.saves).toHaveLength(1);
  expect(world.catalogue.saves[0]!.body).toMatchObject({ description: 'One\nTwo' });
});

test('C-34 keyboard: submit with Enter, then switch on and off', async ({ page, world }) => {
  await asAdmin(page);
  await openServices(page);
  await tabTo(page, link(page, 'Edit GAIA TOUCH'));
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Edit GAIA TOUCH')).toBeFocused();
  await tabTo(page, box(page, 'Price in pesos'));
  await page.keyboard.press('Control+A');
  await page.keyboard.type('650');
  await page.keyboard.press('Enter');
  await expect(link(page, 'Edit GAIA TOUCH')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Switch off GAIA TOUCH')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Keep service')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Switch off')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Switch on GAIA TOUCH')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Switch off GAIA TOUCH')).toBeFocused();
  expect(world.catalogue.saves).toHaveLength(3);
});
