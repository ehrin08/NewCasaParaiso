import { service } from './catalogue-data.ts';
import {
  asAdmin,
  box,
  button,
  count,
  DESKTOP,
  link,
  openAddons,
  openServices,
  PHONE,
  row,
} from './catalogue-helpers.ts';
import { expect, heading, person, signIn, test } from './stand-ins.ts';

test.use({ viewport: DESKTOP });

for (const role of ['super_admin', 'admin'] as const) {
  test(`C-7 C-14 ${role} opens Services from the menu`, async ({ page }) => {
    await signIn(page, person(role));
    const menu = page.getByRole('navigation', { name: 'Main' });
    await expect(menu.getByRole('link')).toHaveText(['Today', 'Services']);
    await menu.getByRole('link', { name: 'Services' }).click();
    await expect(heading(page, 'Services')).toBeFocused();
    await expect(page).toHaveTitle('Services | Casa Paraiso Body and Wellness Spa');
    await expect(menu.getByRole('link', { name: 'Services' })).toHaveAttribute('aria-current', 'page');
    await expect(menu.getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current');
    await page.getByRole('navigation', { name: 'Catalogue' }).getByRole('link', { name: 'Add-ons' }).click();
    await expect(heading(page, 'Add-ons')).toBeFocused();
    await expect(menu.getByRole('link', { name: 'Services' })).toHaveAttribute('aria-current', 'page');
  });
}

for (const role of ['receptionist', 'therapist', 'customer'] as const) {
  test(`C-8 C-9 C-10 C-14 ${role} gets 403, no data and no Services link`, async ({
    page,
    world,
  }) => {
    await signIn(page, person(role));
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(1);
    for (const address of [
      '/admin/services',
      '/admin/services/new',
      '/admin/services/edit/gaia-touch',
      '/admin/services/add-ons',
      '/admin/services/add-ons/new',
      '/admin/services/add-ons/edit/ventosa',
    ]) {
      await page.goto(address);
      await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Services' })).toHaveCount(0);
      await expect(page.getByText('GAIA TOUCH')).toHaveCount(0);
      await expect(page.getByRole('textbox')).toHaveCount(0);
    }
    expect(world.catalogue.saves).toEqual([]);
    expect(world.catalogue.reads).toBe(0);
  });
}

test('C-11 signed out, every catalogue address shows 401 and asks nothing', async ({
  page,
  world,
}) => {
  for (const address of ['/admin/services', '/admin/services/new', '/admin/services/add-ons']) {
    await page.goto(address);
    await expect(heading(page, 'Please sign in.')).toBeVisible();
  }
  expect(world.apiCalls).toEqual([]);
});

test('C-12 a switched-off administrator is signed out on opening', async ({ page, world }) => {
  await asAdmin(page);
  world.add(person('admin', { status: 'inactive' }));
  await page.goto('/admin/services');
  await expect(page.getByRole('alert')).toContainText('This account is inactive.');
  await expect(page.getByText('GAIA TOUCH')).toHaveCount(0);
});

test('no item shows before the server has answered', async ({ page, world }) => {
  await asAdmin(page);
  const release = world.holdApi();
  await page.goto('/admin/services');
  await expect(heading(page, 'Services')).toBeFocused();
  await expect(page.getByText('Loading')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Catalogue' })).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await expect(page.getByText('GAIA TOUCH')).toHaveCount(0);
  await expect(page.getByText('No services yet')).toHaveCount(0);
  release();
  await expect(row(page, 'GAIA TOUCH')).toBeVisible();
  await expect(heading(page, 'Services')).toBeFocused();
});

test('C-30 the services table shows each column', async ({ page }) => {
  await asAdmin(page);
  await openServices(page);
  const table = page.getByRole('table', { name: 'Services' });
  await expect(table.getByRole('columnheader')).toHaveText([
    'Service',
    'Category',
    'Length',
    'Price',
    'Includes',
    'Commission',
    'Status',
    'Actions',
  ]);
  await expect(row(page, 'AURORA BREEZE').getByRole('cell')).toHaveText([
    'Massage',
    '120 minutes',
    '₱849.00',
    'Hot Compress, Hot Stone, VentosaVIP Room',
    'Yes',
    'On',
    /Edit/,
  ]);
  await expect(row(page, 'Gel Polish Plain').getByRole('cell')).toHaveText([
    'Nails',
    'Not set',
    'From ₱499.00',
    'None',
    'No',
    'Off',
    /Edit/,
  ]);
  await expect(link(page, 'Edit GAIA TOUCH')).toBeVisible();
  await expect(button(page, 'Switch off GAIA TOUCH')).toBeVisible();
  await expect(button(page, 'Switch on Gel Polish Plain')).toBeVisible();
  await expect(count(page)).toHaveText('Showing 1 to 3 of 3 services');
  await expect(page.getByRole('button', { name: /delete/i })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
});

test('C-30 the add-ons table shows each column', async ({ page }) => {
  await asAdmin(page);
  await openAddons(page);
  await expect(page.getByRole('table', { name: 'Add-ons' }).getByRole('columnheader')).toHaveText([
    'Add-on',
    'Category',
    'Extra time',
    'Price',
    'Status',
    'Actions',
  ]);
  await expect(row(page, 'Ventosa')).toContainText('No extra time');
  await expect(row(page, 'Back Massage')).toContainText('30 minutes');
  await expect(row(page, 'Removal')).toContainText('Not set');
});

test('C-30 C-34 below 1024 px the items are cards, not a table', async ({ page }) => {
  await asAdmin(page);
  await openServices(page);
  await page.setViewportSize({ width: 1023, height: 800 });
  await expect(page.getByRole('table')).toHaveCount(0);
  const card = row(page, 'AURORA BREEZE');
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('AURORA BREEZE');
  await expect(card).toContainText('₱849.00 · 120 minutes');
  await expect(card).toContainText('Category: Massage');
  await expect(card).toContainText('Includes: Hot Compress, Hot Stone, Ventosa, VIP Room');
  await expect(card).toContainText('Commission: Yes');
  await expect(card.getByRole('link', { name: 'Edit AURORA BREEZE' })).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(page.getByRole('table')).toHaveCount(1);
  await expect(page.locator('ul.cards')).toHaveCount(0);
});

test('C-31 search, status and category work together and stay in the address', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openServices(page);
  const history = await page.evaluate(() => window.history.length);
  const clear = button(page, 'Clear filters');
  await expect(clear).toHaveCount(0);

  await box(page, 'Search by name').pressSequentially('  g ');
  await expect(count(page)).toHaveText('Showing 1 to 2 of 2 services');
  await expect(box(page, 'Search by name')).toBeFocused();
  await expect(box(page, 'Search by name')).toHaveValue('  g ');
  await expect(page).toHaveURL(/\/admin\/services\?search=g$/);

  await box(page, 'Status').selectOption('Off');
  await box(page, 'Category').focus();
  await box(page, 'Category').selectOption('Nails');
  await expect(count(page)).toHaveText('Showing 1 to 1 of 1 service');
  await expect(page).toHaveURL(/\?search=g&status=off&category=nails$/);
  await expect(box(page, 'Category')).toBeFocused();
  expect(await page.evaluate(() => window.history.length)).toBe(history);
  expect(world.catalogue.reads).toBe(1);

  await clear.click();
  await expect(box(page, 'Search by name')).toBeFocused();
  await expect(box(page, 'Search by name')).toHaveValue('');
  await expect(page).toHaveURL(/\/admin\/services$/);
  await expect(count(page)).toHaveText('Showing 1 to 3 of 3 services');
});

test('C-31 the address gives the filters, and Enter applies the search at once', async ({ page }) => {
  await asAdmin(page);
  await openServices(page, '?search=gel&status=off&category=nails&page=9');
  await expect(box(page, 'Search by name')).toHaveValue('gel');
  await expect(box(page, 'Status')).toHaveValue('off');
  await expect(count(page)).toHaveText('Showing 1 to 1 of 1 service');
  await box(page, 'Search by name').fill('gaia');
  await box(page, 'Search by name').press('Enter');
  await expect(page).toHaveURL(/\?search=gaia&status=off&category=nails$/);
  await openServices(page, '?status=sometimes&category=hair&page=-1');
  await expect(box(page, 'Status')).toHaveValue('all');
  await expect(count(page)).toHaveText('Showing 1 to 3 of 3 services');
});

test('C-31 16 items give a second page', async ({ page, world }) => {
  world.catalogue.services = Array.from({ length: 16 }, (_, n) =>
    service(200 + n, `Item ${String(n + 1).padStart(2, '0')}`),
  );
  await asAdmin(page);
  await openServices(page);
  const pages = page.getByRole('navigation', { name: 'Pages' });
  await expect(pages).toContainText('Page 1 of 2');
  await expect(button(page, 'Previous')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Next').click();
  await expect(count(page)).toHaveText('Showing 16 to 16 of 16 services');
  await expect(count(page)).toBeFocused();
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(button(page, 'Next')).toHaveAttribute('aria-disabled', 'true');
  await box(page, 'Status').selectOption('On');
  await expect(page).toHaveURL(/\?status=on$/);
});

test('C-32 no items, and nothing found', async ({ page, world }) => {
  await asAdmin(page);
  await openServices(page);
  await box(page, 'Search by name').fill('zzz');
  await expect(heading(page, 'Services')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No services found' })).toBeVisible();
  await expect(page.getByText('Try another search or filter.')).toBeVisible();
  await expect(box(page, 'Status')).toBeVisible();
  await expect(button(page, 'Clear filters')).toHaveCount(1);
  await button(page, 'Clear filters').click();
  await expect(box(page, 'Search by name')).toBeFocused();

  world.catalogue.services = [];
  world.catalogue.addons = [];
  await page.goto('/admin/services');
  await expect(page.getByRole('heading', { name: 'No services yet' })).toBeVisible();
  await expect(page.getByText('Add the first one.')).toBeVisible();
  await expect(link(page, 'Add service')).toHaveCount(1);
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await link(page, 'Add-ons').click();
  await expect(page.getByRole('heading', { name: 'No add-ons yet' })).toBeVisible();
  await expect(link(page, 'Add add-on')).toHaveCount(1);
});

for (const [name, fault, second] of [
  ['an error', { status: 500, code: 'internal' }, 'Reference code: 7KQ2M9XA'],
  ['offline', 'offline', 'Check your connection, then try again.'],
  ['the request limit', { status: 429, code: 'rate_limited' }, 'Wait a little, then try again.'],
] as const) {
  test(`C-32 loading fails with ${name}: not an empty list, and "Try again"`, async ({
    page,
    world,
  }) => {
    world.catalogue.readFault = fault;
    await asAdmin(page);
    await page.goto('/admin/services');
    await expect(page.getByRole('alert')).toContainText(second);
    await expect(heading(page, 'Services')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByText('No services yet')).toHaveCount(0);
    world.catalogue.readFault = null;
    await button(page, 'Try again').click();
    await expect(row(page, 'GAIA TOUCH')).toBeVisible();
  });
}

for (const address of ['/admin/services/edit/no-such', '/admin/services/add-ons/edit/no-such']) {
  test(`an unknown item shows 404: ${address}`, async ({ page }) => {
    await asAdmin(page);
    await page.goto(address);
    await expect(heading(page, 'We could not find that page.')).toBeVisible();
    await expect(page).toHaveTitle('Not found | Casa Paraiso Body and Wellness Spa');
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: PHONE });

  test('C-34 the two menu links sit side by side and are big enough', async ({ page }) => {
    await asAdmin(page);
    await openServices(page);
    const menu = page.getByRole('navigation', { name: 'Main' });
    const [today, services] = await Promise.all(
      ['Today', 'Services'].map(async (name) => (await menu.getByRole('link', { name }).boundingBox())!),
    );
    expect(today!.y).toBe(services!.y);
    expect(today!.height).toBeGreaterThanOrEqual(44);
    expect(services!.x - (today!.x + today!.width)).toBeCloseTo(4, 0);
  });
});

test('a key pressed just as the search is applied is not put back', async ({ page }) => {
  await asAdmin(page);
  await openServices(page);
  // Types one more letter after the search has gone to the address, before the redraw.
  await page.evaluate(() => {
    const replace = window.history.replaceState.bind(window.history);
    window.history.replaceState = (...args) => {
      replace(...args);
      window.history.replaceState = replace;
      const input = document.querySelector<HTMLInputElement>('input[type=search]')!;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(input, `${input.value}a`);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
  });
  await box(page, 'Search by name').fill('g');
  await expect(page).toHaveURL(/\?search=ga$/);
  await expect(box(page, 'Search by name')).toHaveValue('ga');
});

test('typing at about the pause before searching loses no letter', async ({ page }) => {
  await asAdmin(page);
  await openServices(page);
  await box(page, 'Search by name').pressSequentially('gaia touch', { delay: 300 });
  await expect(box(page, 'Search by name')).toHaveValue('gaia touch');
  await expect(page).toHaveURL(/\?search=gaia\+touch$/);
  await expect(count(page)).toHaveText('Showing 1 to 1 of 1 service');
});

test('Back and the menu link put the search box in step with the address', async ({ page }) => {
  await asAdmin(page);
  await openServices(page, '?search=gaia');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Services' }).click();
  await expect(box(page, 'Search by name')).toHaveValue('');
  await page.goBack();
  await expect(box(page, 'Search by name')).toHaveValue('gaia');
  await page.goForward();
  await expect(box(page, 'Search by name')).toHaveValue('');
});

for (const [what, address] of [
  ['a list', '/admin/services'],
  ['a form', '/admin/services/edit/gaia-touch'],
] as const) {
  test(`C-32 "Try again" on ${what} never leaves focus on nothing`, async ({ page, world }) => {
    world.catalogue.readFault = 'offline';
    await asAdmin(page);
    await page.goto(address);
    const failed = page.getByRole('alert');
    await expect(failed).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await button(page, 'Try again').click();
    await expect(failed).toBeFocused();
    world.catalogue.readFault = null;
    await button(page, 'Try again').click();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });
}
