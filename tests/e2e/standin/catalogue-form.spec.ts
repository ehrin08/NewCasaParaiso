import type { Page } from '@playwright/test';
import {
  asAdmin,
  box,
  button,
  DESKTOP,
  dialog,
  link,
  openAddons,
  openServices,
  row,
  save,
  STALE,
  toast,
  UNCONFIRMED,
} from './catalogue-helpers.ts';
import { expect, heading, person, test } from './stand-ins.ts';

test.use({ viewport: DESKTOP });

const containing = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

async function addService(page: Page) {
  await asAdmin(page);
  await page.goto('/admin/services/new');
  await expect(heading(page, 'Add a service')).toBeFocused();
  await expect(box(page, 'Name')).toBeVisible();
}

async function editService(page: Page, slug: string, name: string) {
  await asAdmin(page);
  await page.goto(`/admin/services/edit/${slug}`);
  await expect(heading(page, `Edit ${name}`)).toBeVisible();
}

async function fillService(page: Page, name = 'Calm Waters') {
  await page.getByRole('radio', { name: 'Massage' }).check();
  await box(page, 'Name').fill(name);
  await box(page, 'Price in pesos').fill('1,499.50');
  await box(page, 'Length in minutes').fill('45');
}

const invalid = async (page: Page, label: string, message: string) => {
  await expect(box(page, label)).toHaveAttribute('aria-invalid', 'true');
  await expect(box(page, label)).toHaveAccessibleDescription(containing(message));
};

test('C-7 C-35 adding a service: it starts off and the list opens searched for it', async ({
  page,
  world,
}) => {
  await addService(page);
  await fillService(page);
  await box(page, 'Description (optional)').fill('A quiet massage.');
  await page.getByRole('checkbox', { name: 'Ventosa (₱200.00)' }).check();
  await page.getByRole('checkbox', { name: 'Includes VIP Room' }).check();
  await save(page).click();
  await expect(toast(page, 'Service created.')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/services\?search=Calm\+Waters$/);
  await expect(row(page, 'Calm Waters')).toContainText('Off');
  await expect(link(page, 'Edit Calm Waters')).toBeFocused();
  expect(world.catalogue.saves).toEqual([
    {
      method: 'POST',
      path: '/api/admin/services',
      body: {
        category: 'massage',
        name: 'Calm Waters',
        description: 'A quiet massage.',
        priceCentavos: 149950,
        priceIsFrom: false,
        durationMinutes: 45,
        includesVipRoom: true,
        includedAddonIds: [1],
      },
    },
  ]);
});

test('C-7 editing keeps the list filters and returns focus to the row', async ({ page, world }) => {
  await asAdmin(page);
  await openServices(page, '?category=massage');
  await link(page, 'Edit GAIA TOUCH').click();
  await expect(heading(page, 'Edit GAIA TOUCH')).toBeFocused();
  await expect(page).toHaveTitle('Edit GAIA TOUCH | Casa Paraiso Body and Wellness Spa');
  await expect(box(page, 'Price in pesos')).toHaveValue('499.00');
  await box(page, 'Price in pesos').fill('649.50');
  await save(page).click();
  await expect(toast(page, 'Service updated.')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/services\?category=massage$/);
  await expect(row(page, 'GAIA TOUCH')).toContainText('₱649.50');
  await expect(link(page, 'Edit GAIA TOUCH')).toBeFocused();
  expect(world.catalogue.saves[0]).toMatchObject({
    method: 'PUT',
    path: '/api/admin/services/12',
    body: { version: 1, priceCentavos: 64950 },
  });
});

test('C-7 a renamed item that leaves the filter: focus goes to the heading', async ({ page }) => {
  await asAdmin(page);
  await openServices(page, '?search=gaia');
  await link(page, 'Edit GAIA TOUCH').click();
  await box(page, 'Name').fill('Renamed');
  await save(page).click();
  await expect(page.getByRole('heading', { name: 'No services found' })).toBeVisible();
  await expect(heading(page, 'Services')).toBeFocused();
});

test('"Back to services" and "Cancel" leave at once with the filters kept', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openServices(page, '?status=on');
  for (const leave of ['Back to services', 'Cancel']) {
    await link(page, 'Edit GAIA TOUCH').click();
    await box(page, 'Name').fill('Changed');
    await link(page, leave).click();
    await expect(page).toHaveURL(/\/admin\/services\?status=on$/);
    await expect(dialog(page)).toHaveCount(0);
  }
  expect(world.catalogue.saves).toEqual([]);
});

test('C-7 adding and editing an add-on', async ({ page, world }) => {
  await asAdmin(page);
  await openAddons(page);
  await link(page, 'Add add-on').click();
  await expect(heading(page, 'Add an add-on')).toBeFocused();
  await expect(box(page, 'Length in minutes')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Nails' }).check();
  await box(page, 'Name').fill('Nail art');
  await box(page, 'Price in pesos').fill('₱150');
  await box(page, 'Extra minutes').fill('15');
  await save(page).click();
  await expect(toast(page, 'Add-on created.')).toBeVisible();
  await expect(page).toHaveURL(/add-ons\?search=Nail\+art$/);
  await link(page, 'Edit Nail art').click();
  await expect(page.getByText('Status: Off')).toBeVisible();
  await box(page, 'Extra minutes').fill('0');
  await save(page).click();
  await expect(toast(page, 'Add-on updated.')).toBeVisible();
  await expect(link(page, 'Edit Nail art')).toBeFocused();
  const fields = { name: 'Nail art', description: null, priceCentavos: 15000 };
  expect(world.catalogue.saves).toEqual([
    {
      method: 'POST',
      path: '/api/admin/addons',
      body: { category: 'nails', ...fields, durationMinutes: 15 },
    },
    {
      method: 'PUT',
      path: '/api/admin/addons/101',
      body: { version: 1, ...fields, durationMinutes: 0 },
    },
  ]);
});

test('the VIP Room add-on says where it is not offered', async ({ page }) => {
  await asAdmin(page);
  await page.goto('/admin/services/add-ons/edit/vip-room');
  await expect(
    page.getByText('Not offered with services that include the VIP Room.'),
  ).toBeVisible();
});

test('C-15 C-18 an empty form marks each field and focuses the first', async ({ page, world }) => {
  await addService(page);
  await save(page).click();
  await expect(page.getByRole('radio', { name: 'Massage' })).toBeFocused();
  await expect(page.getByRole('group', { name: 'Category' })).toHaveAccessibleDescription(
    /Choose a category\./,
  );
  await invalid(page, 'Name', 'Enter a name.');
  await invalid(page, 'Price in pesos', 'Enter a price.');
  expect(world.catalogue.saves).toEqual([]);
});

for (const [label, value, message] of [
  ['Name', '   ', 'Enter a name.'],
  ['Name', 'a'.repeat(256), 'Use 255 characters or fewer.'],
  ['Description (optional)', 'a'.repeat(2001), 'Use 2,000 characters or fewer.'],
  ['Price in pesos', 'free', 'Enter the price in pesos, such as 649 or 649.50.'],
  ['Price in pesos', '649,50', 'Enter the price in pesos, such as 649 or 649.50.'],
  ['Price in pesos', '-1', 'The price cannot be below ₱0.00.'],
  ['Price in pesos', '1.005', 'Use no more than two decimal places.'],
  ['Price in pesos', '100000000', 'Use ₱99,999,999.99 or less.'],
  ['Length in minutes', '60.5', 'Enter whole minutes, such as 45.'],
  ['Length in minutes', '14', 'Enter 15 to 480 minutes.'],
  ['Length in minutes', '481', 'Enter 15 to 480 minutes.'],
] as const) {
  test(`C-15 to C-18 ${label} "${value.slice(0, 12)}" (${value.length}) is refused`, async ({
    page,
    world,
  }) => {
    await addService(page);
    await fillService(page);
    await box(page, label).fill(value);
    await save(page).click();
    await invalid(page, label, message);
    await expect(box(page, label)).toBeFocused();
    await expect(box(page, label)).toHaveValue(value);
    expect(world.catalogue.saves).toEqual([]);
  });
}

for (const [value, message] of [
  ['-1', 'Enter whole minutes, such as 30.'],
  ['0.5', 'Enter whole minutes, such as 30.'],
  ['481', 'Enter 0 to 480 minutes.'],
] as const) {
  test(`C-19 extra minutes ${value} is refused`, async ({ page, world }) => {
    await asAdmin(page);
    await page.goto('/admin/services/add-ons/edit/ventosa');
    await box(page, 'Extra minutes').fill(value);
    await save(page).click();
    await invalid(page, 'Extra minutes', message);
    await expect(box(page, 'Extra minutes')).toBeFocused();
    expect(world.catalogue.saves).toEqual([]);
  });
}

test('a message shows on leaving a field and goes when it is put right', async ({ page }) => {
  await addService(page);
  await box(page, 'Price in pesos').fill('x');
  await box(page, 'Price in pesos').press('Tab');
  await invalid(page, 'Price in pesos', 'Enter the price in pesos');
  await box(page, 'Price in pesos').fill('5');
  await expect(box(page, 'Price in pesos')).not.toHaveAttribute('aria-invalid');
});

test('C-20 a switched-on item cannot lose its length', async ({ page, world }) => {
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  await box(page, 'Length in minutes').fill('');
  await save(page).click();
  await invalid(page, 'Length in minutes', 'Enter the length. A switched-on service needs one.');
  expect(world.catalogue.saves).toEqual([]);
});

test('C-20 a switched-off item saves without a length', async ({ page, world }) => {
  await editService(page, 'gel-polish-plain', 'Gel Polish Plain');
  await box(page, 'Price in pesos').fill('500');
  await save(page).click();
  await expect(toast(page, 'Service updated.')).toBeVisible();
  expect(world.catalogue.saves[0]!.body).toMatchObject({ durationMinutes: null });
});

test('C-23 C-26 on edit, category is plain text and commission cannot be changed', async ({
  page,
}) => {
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  await expect(page.getByText('Category: Massage')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByText('gaia-touch')).toHaveCount(0);
  await expect(page.getByText('Earns commission. All massage services do.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /commission/i })).toHaveCount(0);
  await expect(page.getByText('Status: On')).toBeVisible();
  await expect(page.getByText('Switch it on or off from the list.')).toBeVisible();
});

test('C-26 C-27 fields follow the category, and changing it clears them', async ({ page }) => {
  await addService(page);
  const from = page.getByRole('checkbox', { name: 'Price is from' });
  const vip = page.getByRole('checkbox', { name: 'Includes VIP Room' });
  const ventosa = page.getByRole('checkbox', { name: 'Ventosa (₱200.00)' });
  for (const hidden of [from, vip, ventosa]) await expect(hidden).toHaveCount(0);
  await expect(page.getByText(/commission/i)).toHaveCount(0);

  await page.getByRole('radio', { name: 'Massage' }).check();
  await vip.check();
  await ventosa.check();
  await expect(from).toHaveCount(0);
  await page.getByRole('radio', { name: 'Nails' }).check();
  await expect(page.getByText('No commission. Nail services earn none.')).toBeVisible();
  await expect(vip).toHaveCount(0);
  await expect(ventosa).toHaveCount(0);
  await from.check();
  await page.getByRole('radio', { name: 'Massage' }).check();
  await expect(vip).not.toBeChecked();
  await expect(ventosa).not.toBeChecked();
  await page.getByRole('radio', { name: 'Nails' }).check();
  await expect(from).not.toBeChecked();
});

test('C-24 only add-ons that can be included are listed', async ({ page }) => {
  await addService(page);
  await page.getByRole('radio', { name: 'Massage' }).check();
  const group = page.getByRole('group', { name: 'Included add-ons' });
  await expect(group.getByRole('checkbox')).toHaveCount(3);
  await expect(group.locator('label')).toHaveText([
    'Hot Compress (₱200.00)',
    'Hot Stone (₱200.00)',
    'Ventosa (₱200.00)',
  ]);
});

test('C-24 a switched-off add-on already included stays listed, and none available says so', async ({
  page,
  world,
}) => {
  world.catalogue.addons = world.catalogue.addons.map((one) =>
    one.id <= 3 ? { ...one, isActive: false } : one,
  );
  await editService(page, 'aurora-breeze', 'AURORA BREEZE');
  const off = page.getByRole('checkbox', { name: 'Ventosa (switched off)' });
  await expect(off).toBeChecked();
  await off.uncheck();
  await expect(off).not.toBeChecked();
  await page.goto('/admin/services/new');
  await page.getByRole('radio', { name: 'Massage' }).check();
  await expect(page.getByText('No add-ons can be included yet.')).toBeVisible();
});

test('C-21 C-33 a taken name lands on Name, with every value kept', async ({ page }) => {
  await addService(page);
  await fillService(page, 'gaia touch');
  await page.getByRole('checkbox', { name: 'Ventosa (₱200.00)' }).check();
  await save(page).click();
  await invalid(page, 'Name', 'Another service already has this name.');
  await expect(box(page, 'Name')).toBeFocused();
  await box(page, 'Price in pesos').fill('2');
  await invalid(page, 'Name', 'Another service already has this name.');
  await expect(box(page, 'Length in minutes')).toHaveValue('45');
  await expect(page.getByRole('checkbox', { name: 'Ventosa (₱200.00)' })).toBeChecked();
  await box(page, 'Name').fill('Other');
  await expect(box(page, 'Name')).not.toHaveAttribute('aria-invalid');
});

test('C-21 a taken add-on name', async ({ page }) => {
  await asAdmin(page);
  await page.goto('/admin/services/add-ons/new');
  await page.getByRole('radio', { name: 'Massage' }).check();
  await box(page, 'Name').fill('VENTOSA');
  await box(page, 'Price in pesos').fill('2');
  await save(page).click();
  await invalid(page, 'Name', 'Another add-on already has this name.');
});

test('C-25 extra minutes on an included add-on are refused under the field', async ({
  page,
  world,
}) => {
  world.catalogue.saveFault = { status: 409, code: 'addon_in_use', names: ['AURORA BREEZE'] };
  await asAdmin(page);
  await page.goto('/admin/services/add-ons/edit/ventosa');
  await box(page, 'Extra minutes').fill('10');
  await save(page).click();
  await invalid(page, 'Extra minutes', 'Keep this at 0. It is included in: AURORA BREEZE.');
  await expect(box(page, 'Extra minutes')).toBeFocused();
});

test('C-24 C-33 an add-on that can no longer be included stays listed until unticked', async ({
  page,
  world,
}) => {
  world.catalogue.saveFault = { status: 409, code: 'addon_unavailable', names: ['Ventosa'] };
  await editService(page, 'aurora-breeze', 'AURORA BREEZE');
  await save(page).click();
  const group = page.getByRole('group', { name: 'Included add-ons' });
  const message = 'Ventosa can no longer be included. Untick it and save again.';
  await expect(group).toHaveAccessibleDescription(containing(message));
  await expect(group.getByRole('checkbox').first()).toBeFocused();
  const ventosa = page.getByRole('checkbox', { name: 'Ventosa (₱200.00)' });
  await expect(ventosa).toBeChecked();
  await ventosa.uncheck();
  await expect(page.getByText(message)).toHaveCount(0);
});

test('C-33 field errors from the server land on their fields', async ({ page, world }) => {
  world.catalogue.saveFault = {
    status: 422,
    code: 'invalid',
    fields: { priceCentavos: 'Server says no.', durationMinutes: 'Nor this.' },
  };
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  await save(page).click();
  await invalid(page, 'Price in pesos', 'Server says no.');
  await invalid(page, 'Length in minutes', 'Nor this.');
  await expect(box(page, 'Price in pesos')).toBeFocused();
});

for (const [name, fault, text] of [
  ['an error', { status: 500, code: 'internal' }, 'Reference code: 7KQ2M9XA'],
  ['the request limit', { status: 429, code: 'rate_limited' }, 'Too many requests were sent.'],
] as const) {
  test(`C-33 a save that fails with ${name} keeps the values`, async ({ page, world }) => {
    world.catalogue.saveFault = fault;
    await editService(page, 'gaia-touch', 'GAIA TOUCH');
    await box(page, 'Name').fill('Changed');
    await save(page).click();
    await expect(page.getByRole('alert')).toContainText(text);
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(box(page, 'Name')).toHaveValue('Changed');
  });
}

for (const [name, fault] of [
  ['a lost connection', 'lost'],
  ['an unavailable service', { status: 503, code: 'unavailable' }],
] as const) {
  test(`C-39 ${name}: not confirmed, values kept, nothing sent again by itself`, async ({
    page,
    world,
  }) => {
    await page.clock.install();
    world.catalogue.saveFault = fault;
    await addService(page);
    await fillService(page);
    await save(page).click();
    await expect(page.getByRole('alert')).toHaveText(containing(UNCONFIRMED));
    await expect(box(page, 'Name')).toHaveValue('Calm Waters');
    await page.clock.fastForward('10:00');
    expect(world.catalogue.saves).toHaveLength(1);
  });
}

test('C-39 trying again after a lost answer makes no second item', async ({ page, world }) => {
  world.catalogue.saveFault = 'lost';
  await addService(page);
  await fillService(page);
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText(UNCONFIRMED);
  world.catalogue.saveFault = null;
  await save(page).click();
  await invalid(page, 'Name', 'Another service already has this name.');
  expect(world.catalogue.services.filter((one) => one.name === 'Calm Waters')).toHaveLength(1);
});

test('presses while saving do nothing', async ({ page, world }) => {
  await addService(page);
  await fillService(page);
  const release = world.catalogue.hold();
  await save(page).click();
  const pending = button(page, 'Saving...');
  await expect(pending).toHaveAttribute('aria-disabled', 'true');
  await pending.click({ force: true });
  await box(page, 'Name').press('Enter');
  release();
  await expect(toast(page, 'Service created.')).toBeVisible();
  expect(world.catalogue.saves).toHaveLength(1);
});

test('C-28 a stale edit keeps the typed values until "Reload"', async ({ page, world }) => {
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  await box(page, 'Name').fill('Mine');
  Object.assign(world.catalogue.services[1]!, { version: 2, name: 'Theirs' });
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText(STALE);
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(page.getByText('Reloading replaces what you typed.')).toBeVisible();
  await expect(box(page, 'Name')).toHaveValue('Mine');
  await expect(save(page)).toHaveAttribute('aria-disabled', 'true');
  await save(page).click({ force: true });
  expect(world.catalogue.saves).toHaveLength(1);

  await button(page, 'Reload').click();
  await expect(heading(page, 'Edit Theirs')).toBeFocused();
  await expect(box(page, 'Name')).toHaveValue('Theirs');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await save(page).click();
  await expect(toast(page, 'Service updated.')).toBeVisible();
  expect(world.catalogue.saves[1]!.body.version).toBe(2);
});

const zeroTitle = 'Save with a price of ₱0.00?';

test('C-37 a new price of zero asks first', async ({ page, world }) => {
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  await box(page, 'Price in pesos').fill('0');
  await save(page).click();
  await expect(dialog(page)).toHaveAccessibleName(zeroTitle);
  await expect(button(page, 'Change price')).toBeFocused();
  await button(page, 'Change price').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(box(page, 'Price in pesos')).toBeFocused();
  await save(page).click();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(box(page, 'Price in pesos')).toBeFocused();
  expect(world.catalogue.saves).toEqual([]);
  await save(page).click();
  await button(page, 'Save at ₱0.00').click();
  await expect(toast(page, 'Service updated.')).toBeVisible();
  expect(world.catalogue.saves[0]!.body.priceCentavos).toBe(0);
});

test('C-37 an unchanged price of zero does not ask', async ({ page, world }) => {
  world.catalogue.services[1]!.priceCentavos = 0;
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  await box(page, 'Name').fill('Free');
  await save(page).click();
  await expect(toast(page, 'Service updated.')).toBeVisible();
});

/** Whether reloading or closing now would bring up the browser's own warning. */
const warns = (page: Page) =>
  page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });

test('C-38 the browser warns only while something differs from what was loaded', async ({
  page,
}) => {
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  expect(await warns(page)).toBe(false);
  await box(page, 'Name').fill('Changed');
  await expect.poll(() => warns(page)).toBe(true);
  await box(page, 'Name').fill('GAIA TOUCH');
  await expect.poll(() => warns(page)).toBe(false);
  await page.getByRole('checkbox', { name: 'Includes VIP Room' }).check();
  await expect.poll(() => warns(page)).toBe(true);
  await save(page).click();
  await expect(toast(page, 'Service updated.')).toBeVisible();
  expect(await warns(page)).toBe(false);
});

test('C-38 a real reload asks, and links inside the app do not', async ({ page }) => {
  await addService(page);
  expect(await warns(page)).toBe(false);
  await box(page, 'Name').fill('Half typed');
  const asked: string[] = [];
  page.on('dialog', (shown) => {
    asked.push(shown.type());
    void shown.dismiss();
  });
  await page.evaluate(() => window.location.reload());
  await expect.poll(() => asked).toEqual(['beforeunload']);
  await expect(box(page, 'Name')).toHaveValue('Half typed');
  await link(page, 'Back to services').click();
  await expect(heading(page, 'Services')).toBeVisible();
  expect(asked).toHaveLength(1);
});

for (const [address, title, back] of [
  ['edit/gaia-touch', 'Edit service', 'Back to services'],
  ['add-ons/edit/ventosa', 'Edit add-on', 'Back to add-ons'],
] as const) {
  test(`C-32 while ${address} loads: heading and back link, no empty fields`, async ({
    page,
    world,
  }) => {
    await asAdmin(page);
    const release = world.holdApi();
    await page.goto(`/admin/services/${address}`);
    await expect(heading(page, title)).toBeVisible();
    await expect(page).toHaveTitle(`${title} | Casa Paraiso Body and Wellness Spa`);
    await expect(link(page, back)).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    release();
    await expect(box(page, 'Name')).toBeVisible();
  });
}

test('C-32 a form that cannot load says so, with the back link', async ({ page, world }) => {
  world.catalogue.readFault = 'offline';
  await asAdmin(page);
  await page.goto('/admin/services/new');
  await expect(page.getByRole('alert')).toContainText('We could not complete that request.');
  await expect(link(page, 'Back to services')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
});

test('C-28 "Reload" that is refused for the role shows 403', async ({ page, world }) => {
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  Object.assign(world.catalogue.services[1]!, { version: 2 });
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText(STALE);
  world.add(person('admin', { role: 'receptionist' }));
  await button(page, 'Reload').click();
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
});

test('a save whose form has been left moves nothing and says nothing', async ({ page, world }) => {
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  await box(page, 'Name').fill('Late answer');
  const release = world.catalogue.hold();
  await save(page).click();
  await expect(button(page, 'Saving...')).toBeVisible();
  await link(page, 'Back to services').click();
  await link(page, 'Add-ons').click();
  await expect(heading(page, 'Add-ons')).toBeFocused();
  const answered = page.waitForResponse('**/api/admin/services/12');
  release();
  await (await answered).finished();
  // Time for the app to have acted on it, had it been going to.
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/admin\/services\/add-ons$/);
  await expect(page.getByText('Service updated.')).toHaveCount(0);
});

test('a "Reload" that fails keeps what was typed, and "Save" stays blocked', async ({
  page,
  world,
}) => {
  await editService(page, 'gaia-touch', 'GAIA TOUCH');
  await box(page, 'Name').fill('Mine');
  Object.assign(world.catalogue.services[1]!, { version: 2 });
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText(STALE);
  world.catalogue.readFault = 'offline';
  await button(page, 'Reload').click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'We could not complete that request.' }),
  ).toBeVisible();
  await expect(box(page, 'Name')).toHaveValue('Mine');
  await expect(save(page)).toHaveAttribute('aria-disabled', 'true');
  await save(page).click({ force: true });
  expect(world.catalogue.saves).toHaveLength(1);
});
