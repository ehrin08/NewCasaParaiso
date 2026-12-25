import {
  asAdmin,
  box,
  button,
  count,
  DESKTOP,
  dialog,
  link,
  openAddons,
  openServices,
  PHONE,
  row,
  STALE,
  toast,
} from './catalogue-helpers.ts';
import { expect, heading, test } from './stand-ins.ts';

test.use({ viewport: DESKTOP });

for (const viewport of [DESKTOP, PHONE]) {
  test(`C-29 switching off asks first, at ${viewport.width} px`, async ({ page, world }) => {
    await page.setViewportSize(viewport);
    await asAdmin(page);
    await openServices(page);
    const off = button(page, 'Switch off GAIA TOUCH');
    await off.click();
    await expect(dialog(page)).toHaveAccessibleName('Switch off GAIA TOUCH?');
    await expect(dialog(page)).toHaveAccessibleDescription(
      'It cannot be chosen for new visits. Visits already booked keep it. You can switch it on again.',
    );
    await expect(button(page, 'Keep service')).toBeFocused();
    await button(page, 'Keep service').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(off).toBeFocused();
    await off.click();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(off).toBeFocused();
    expect(world.catalogue.saves).toEqual([]);

    await off.click();
    const release = world.catalogue.hold();
    await button(page, 'Switch off').click();
    await expect(button(page, 'Switching off...')).toHaveAttribute('aria-disabled', 'true');
    await button(page, 'Switching off...').click({ force: true });
    release();
    await expect(toast(page, 'Service updated.')).toBeVisible();
    await expect(dialog(page)).toHaveCount(0);
    const on = button(page, 'Switch on GAIA TOUCH');
    await expect(on).toBeFocused();
    await expect(row(page, 'GAIA TOUCH')).toContainText('Off');
    expect(world.catalogue.saves).toEqual([
      { method: 'PUT', path: '/api/admin/services/12/active', body: { version: 1, isActive: false } },
    ]);

    // C-7: on again, without asking, and with its values unchanged.
    await on.click();
    await expect(button(page, 'Switch off GAIA TOUCH')).toBeFocused();
    await expect(row(page, 'GAIA TOUCH')).toContainText('₱499.00');
  });
}

test('C-7 an add-on is switched off and on, and a hidden row leaves focus on the count', async ({
  page,
}) => {
  await asAdmin(page);
  await openAddons(page);
  await box(page, 'Status').selectOption('On');
  await button(page, 'Switch off Back Massage').click();
  await expect(button(page, 'Keep add-on')).toBeFocused();
  await button(page, 'Switch off').click();
  await expect(toast(page, 'Add-on updated.')).toBeVisible();
  await expect(count(page)).toBeFocused();
  await expect(row(page, 'Back Massage')).toHaveCount(0);
});

async function refused(page: import('@playwright/test').Page, title: string, message: string) {
  await expect(dialog(page)).toHaveAccessibleName(title);
  await expect(dialog(page).getByRole('alert')).toHaveText(message);
  await expect(dialog(page).getByRole('button').first()).toBeFocused();
}

test('C-20 switching on with no length leads to the length', async ({ page }) => {
  await asAdmin(page);
  await openServices(page, '?status=off');
  await button(page, 'Switch on Gel Polish Plain').click();
  await refused(
    page,
    'Gel Polish Plain cannot be switched on',
    'Set the length before switching this on.',
  );
  await button(page, 'Close').click();
  await expect(button(page, 'Switch on Gel Polish Plain')).toBeFocused();
  await button(page, 'Switch on Gel Polish Plain').click();
  await button(page, 'Set the length').click();
  await expect(heading(page, 'Edit Gel Polish Plain')).toBeVisible();
  await expect(box(page, 'Length in minutes')).toBeFocused();
  await link(page, 'Back to services').click();
  await expect(page).toHaveURL(/\?status=off$/);
});

test('C-20 switching on an add-on with no extra minutes', async ({ page }) => {
  await asAdmin(page);
  await openAddons(page);
  await button(page, 'Switch on Removal').click();
  await refused(
    page,
    'Removal cannot be switched on',
    'Set the extra minutes before switching this on.',
  );
  await button(page, 'Set the minutes').click();
  await expect(box(page, 'Extra minutes')).toBeFocused();
});

test('C-36 a package with a switched-off add-on names it', async ({ page, world }) => {
  world.catalogue.services[0]!.isActive = false;
  world.catalogue.addons[0]!.isActive = false;
  await asAdmin(page);
  await openServices(page);
  await button(page, 'Switch on AURORA BREEZE').click();
  await refused(
    page,
    'AURORA BREEZE cannot be switched on',
    'Switch on Ventosa first, or remove it from this service.',
  );
  await button(page, 'Edit service').click();
  await expect(heading(page, 'Edit AURORA BREEZE')).toBeVisible();
});

test('C-25 switching off an included add-on names the packages', async ({ page, world }) => {
  await asAdmin(page);
  await openAddons(page);
  await button(page, 'Switch off Ventosa').click();
  await button(page, 'Switch off').click();
  await refused(
    page,
    'Ventosa cannot be switched off',
    'It is included in: AURORA BREEZE. Remove it from them, or switch them off, first.',
  );
  await expect(world.catalogue.addons[0]!.isActive).toBe(true);
  await button(page, 'Go to services').click();
  await expect(heading(page, 'Services')).toBeFocused();
});

test('C-28 a stale switch reloads the list', async ({ page, world }) => {
  await asAdmin(page);
  await openServices(page);
  Object.assign(world.catalogue.services[1]!, { version: 2, priceCentavos: 100 });
  await button(page, 'Switch off GAIA TOUCH').click();
  await button(page, 'Switch off').click();
  await refused(page, 'GAIA TOUCH was not changed', STALE);
  await button(page, 'Reload').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(row(page, 'GAIA TOUCH')).toContainText('₱1.00');
  await expect(row(page, 'GAIA TOUCH')).toContainText('On');
  await expect(link(page, 'Edit GAIA TOUCH')).toBeFocused();
});

test('a switch that fails otherwise can be tried again, and only then', async ({ page, world }) => {
  world.catalogue.saveFault = 'offline';
  await asAdmin(page);
  await openServices(page);
  await button(page, 'Switch off GAIA TOUCH').click();
  await button(page, 'Switch off').click();
  await refused(
    page,
    'GAIA TOUCH',
    'We could not confirm that GAIA TOUCH was changed. Check your connection, then try again.',
  );
  expect(world.catalogue.saves).toHaveLength(1);
  world.catalogue.saveFault = null;
  await button(page, 'Try again').click();
  await expect(toast(page, 'Service updated.')).toBeVisible();
  await expect(button(page, 'Switch on GAIA TOUCH')).toBeFocused();
});

test('a second failure of the same kind is announced again', async ({ page, world }) => {
  world.catalogue.saveFault = 'offline';
  await asAdmin(page);
  await openServices(page);
  await button(page, 'Switch off GAIA TOUCH').click();
  await button(page, 'Switch off').click();
  const alert = dialog(page).getByRole('alert');
  await alert.evaluate((one) => one.setAttribute('data-first', ''));
  await button(page, 'Try again').click();
  await expect.poll(() => world.catalogue.saves.length).toBe(2);
  await expect(alert).not.toHaveAttribute('data-first');
  await expect(button(page, 'Try again')).toBeFocused();
});

test('C-30 the status word is never broken in two', async ({ page }) => {
  await asAdmin(page);
  await openServices(page);
  const badge = row(page, 'Gel Polish Plain').getByText('Off', { exact: true });
  expect((await badge.boundingBox())!.height).toBeLessThan(30);
});

test('an error the server answered says it was not changed', async ({ page, world }) => {
  world.catalogue.saveFault = { status: 500, code: 'internal' };
  await asAdmin(page);
  await openServices(page);
  await button(page, 'Switch off GAIA TOUCH').click();
  await button(page, 'Switch off').click();
  await refused(
    page,
    'GAIA TOUCH was not changed',
    'We could not complete that request. Reference code: 7KQ2M9XA',
  );
});

test('a list that cannot be reloaded after a stale switch keeps "was not changed"', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openServices(page);
  Object.assign(world.catalogue.services[1]!, { version: 2 });
  await button(page, 'Switch off GAIA TOUCH').click();
  await button(page, 'Switch off').click();
  world.catalogue.readFault = 'offline';
  await button(page, 'Reload').click();
  await refused(
    page,
    'GAIA TOUCH was not changed',
    'This service is not available right now. Check your connection, then try again.',
  );
});

// 3
test('while one switch waits, the other switch buttons do nothing', async ({ page, world }) => {
  await asAdmin(page);
  await openServices(page);
  const release = world.catalogue.hold();
  await button(page, 'Switch on Gel Polish Plain').click();
  const other = button(page, 'Switch off GAIA TOUCH');
  await expect(other).toHaveAttribute('aria-disabled', 'true');
  await other.click({ force: true });
  await expect(dialog(page)).toHaveCount(0);
  release();
  await expect(dialog(page)).toBeVisible();
  expect(world.catalogue.saves).toHaveLength(1);
});

test('closing while "Try again" waits keeps the right words on the row', async ({
  page,
  world,
}) => {
  world.catalogue.saveFault = 'offline';
  await asAdmin(page);
  await openServices(page);
  await button(page, 'Switch off GAIA TOUCH').click();
  await button(page, 'Switch off').click();
  await expect(button(page, 'Try again')).toBeVisible();
  world.catalogue.saveFault = null;
  const release = world.catalogue.hold();
  await button(page, 'Try again').click();
  await button(page, 'Close').click();
  await expect(button(page, 'Switching off... GAIA TOUCH')).toHaveAttribute('aria-disabled', 'true');
  release();
  await expect(button(page, 'Switch on GAIA TOUCH')).toBeVisible();
});

for (const [name, between] of [
  ['at once', null],
  ['after another error', { status: 429, code: 'rate_limited' }],
] as const) {
  test(`C-28 a lost answer, then stale ${name}: the title claims nothing`, async ({
    page,
    world,
  }) => {
    world.catalogue.saveFault = 'lost';
    await asAdmin(page);
    await openServices(page);
    await button(page, 'Switch off GAIA TOUCH').click();
    await button(page, 'Switch off').click();
    await expect(dialog(page)).toContainText('We could not confirm');
    if (between) {
      world.catalogue.saveFault = between;
      await button(page, 'Try again').click();
      await expect(dialog(page)).toContainText('Too many requests');
    }
    world.catalogue.saveFault = null;
    await button(page, 'Try again').click();
    await refused(page, 'GAIA TOUCH', STALE);
    world.catalogue.readFault = 'offline';
    await button(page, 'Reload').click();
    await expect(dialog(page)).toContainText('This service is not available');
    await expect(dialog(page)).toHaveAccessibleName('GAIA TOUCH');
  });
}
