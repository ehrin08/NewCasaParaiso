// The Services pages: the built screens, our Worker and casa-test together (design 0004,
// sections 6 and 10). The real menu is only read. What is saved is made up, and removed.
import type { Page } from '@playwright/test';
import { apiSettings, sharedEmail } from '../../scripts/lib/accounts.ts';
import { TEST_ITEM } from '../../scripts/lib/catalogue-cleanup.ts';
import { testAccountPassword } from '../../scripts/lib/test-password.ts';
import { formatPesos } from '../../shared/catalogue.ts';
import { SESSION_KEY } from '../../src/auth/session.ts';
import {
  addService,
  databaseTime,
  madeUpNames,
  profileId,
  read,
  removeRunItems,
  saveAddon,
} from './casa-catalogue.ts';
import { openDb, reach } from './casa-test.ts';
import { expect, heading, signInForm, signOutButton, test } from './browser.ts';

const STALE = 'Someone else changed this item. Reload it and check before saving again.';
const FORBIDDEN = 'You do not have access to this page.';

const names = madeUpNames();
let startedAt: Date;
/** The administrator's sign-in, kept in memory only and used by every test but one. */
let adminState: Awaited<ReturnType<ReturnType<Page['context']>['storageState']>> | undefined;

test.beforeAll(async () => {
  const db = await openDb();
  try {
    startedAt = await databaseTime(db);
  } finally {
    await db.end();
  }
});

test.afterAll(async () => {
  if (startedAt) await removeRunItems({ startedAt, run: names.run });

  // Ends the session on the server too, so none is left behind.
  const stored = adminState?.origins
    .flatMap((origin) => origin.localStorage)
    .find((entry) => entry.name === SESSION_KEY);
  if (!stored) return;
  const { url, publishableKey } = apiSettings();
  const { access_token } = JSON.parse(stored.value) as { access_token: string };
  await reach('signing the administrator out', () =>
    fetch(`${url}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: publishableKey, Authorization: `Bearer ${access_token}` },
    }),
  );
});

async function asAdmin(page: Page) {
  if (adminState) return page.context().setStorageState(adminState);
  await page.goto('/sign-in');
  await signInForm(page, sharedEmail('admin'), testAccountPassword(), signOutButton(page));
  await page.waitForURL('**/admin');
  adminState = await page.context().storageState();
}

const box = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const toast = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const dialog = (page: Page) => page.getByRole('dialog');
/** The table row of one item, by its own name and not by what it includes. */
const row = (page: Page, name: string) =>
  page
    .locator('tbody tr')
    .filter({ has: page.locator('th .item-name').getByText(name, { exact: true }) });

const addonsFound = (name: string) =>
  `/admin/services/add-ons?search=${encodeURIComponent(name)}`;
const servicesFound = (name: string) => `/admin/services?search=${encodeURIComponent(name)}`;

/** An item as the database holds it now. */
async function stored(table: 'services' | 'addons', name: string) {
  const rows = await read<{ id: string; price: string; active: boolean }>(
    'reading a made-up item',
    `select id, (price * 100)::bigint as price, is_active as active
     from app.${table} where lower(name) = lower($1)`,
    [name],
  );
  expect(rows, name).toHaveLength(1);
  return { id: rows[0]!.id, price: Number(rows[0]!.price), active: rows[0]!.active };
}

test('an administrator sees the real switched-on massage services as the database has them', async ({
  page,
}) => {
  const real = await read<{ name: string; price: string; minutes: number }>(
    'reading the real menu',
    `select name, (price * 100)::bigint as price, duration_minutes as minutes
     from app.services
     where category = 'massage' and is_active and slug !~ $1
     order by lower(name), id`,
    [TEST_ITEM],
  );
  expect(real.length, 'no massage service is switched on').toBeGreaterThan(0);

  await asAdmin(page);
  const answered = page.waitForResponse('**/api/admin/catalogue');
  await page.goto('/admin/services?status=on&category=massage');
  expect((await answered).status()).toBe(200);
  await expect(heading(page, 'Services')).toBeVisible();

  // 15 to a page.
  for (let start = 0; start < real.length; start += 15) {
    if (start > 0) await button(page, 'Next').click();
    for (const service of real.slice(start, start + 15)) {
      const cells = row(page, service.name).locator('td');
      await expect(cells.nth(1), service.name).toHaveText(`${service.minutes} minutes`);
      await expect(cells.nth(2), service.name).toHaveText(formatPesos(Number(service.price)));
    }
  }
});

test('a new add-on and package are saved, switched, priced and recorded in the history', async ({
  page,
}) => {
  const addon = names.next('Add-on');
  const pack = names.next('Package');
  await asAdmin(page);

  await test.step('add the add-on and switch it on', async () => {
    await page.goto('/admin/services/add-ons/new');
    await page.getByRole('radio', { name: 'Massage' }).check();
    await box(page, 'Name').fill(addon);
    await box(page, 'Price in pesos').fill('150');
    await box(page, 'Extra minutes').fill('0');
    await button(page, 'Save').click();
    await expect(toast(page, 'Add-on created.')).toBeVisible();
    await button(page, `Switch on ${addon}`).click();
    await expect(button(page, `Switch off ${addon}`)).toBeVisible();
  });

  await test.step('add a package that includes it and switch it on', async () => {
    await page.goto('/admin/services/new');
    await page.getByRole('radio', { name: 'Massage' }).check();
    await box(page, 'Name').fill(pack);
    await box(page, 'Price in pesos').fill('999');
    await box(page, 'Length in minutes').fill('60');
    await page.getByRole('checkbox', { name: `${addon} (${formatPesos(15000)})` }).check();
    await button(page, 'Save').click();
    await expect(toast(page, 'Service created.')).toBeVisible();
    await button(page, `Switch on ${pack}`).click();
    await expect(button(page, `Switch off ${pack}`)).toBeVisible();
    await expect(row(page, pack)).toContainText(addon);
  });

  await test.step('the add-on cannot be switched off while the package is on', async () => {
    await page.goto(addonsFound(addon));
    await button(page, `Switch off ${addon}`).click();
    const refused = page.waitForResponse('**/api/admin/addons/*/active');
    await button(page, 'Switch off').click();
    expect((await refused).status()).toBe(409);
    await expect(dialog(page)).toHaveAccessibleName(`${addon} cannot be switched off`);
    await expect(dialog(page).getByRole('alert')).toHaveText(
      `It is included in: ${pack}. Remove it from them, or switch them off, first.`,
    );
    await button(page, 'Close').click();
    expect((await stored('addons', addon)).active).toBe(true);
  });

  await test.step('a price with centavos is saved and read back', async () => {
    await page.goto(servicesFound(pack));
    await link(page, `Edit ${pack}`).click();
    await box(page, 'Price in pesos').fill('1,234.56');
    await button(page, 'Save').click();
    await expect(toast(page, 'Service updated.')).toBeVisible();
    expect((await stored('services', pack)).price).toBe(123456);
    // Loaded again from the server, not remembered by the page.
    await page.reload();
    await expect(row(page, pack).locator('td').nth(2)).toHaveText(formatPesos(123456));
    await link(page, `Edit ${pack}`).click();
    await expect(box(page, 'Price in pesos')).toHaveValue('1234.56');
  });

  await test.step('the package, and then the add-on, are switched off', async () => {
    for (const [name, list] of [
      [pack, servicesFound(pack)],
      [addon, addonsFound(addon)],
    ] as const) {
      await page.goto(list);
      await button(page, `Switch off ${name}`).click();
      await button(page, 'Switch off').click();
      await expect(button(page, `Switch on ${name}`)).toBeVisible();
    }
    expect((await stored('services', pack)).active).toBe(false);
    expect((await stored('addons', addon)).active).toBe(false);
  });

  await test.step('the price history has who did it and each price', async () => {
    const administrator = await profileId('admin');
    const history = async (column: 'service_id' | 'addon_id', id: string) =>
      (
        await read<{ version: number; price: string; active: boolean; by: string }>(
          'reading the price history',
          `select version, (price * 100)::bigint as price, is_active as active, changed_by as by
           from app.catalogue_changes where ${column} = $1 order by version`,
          [id],
        )
      ).map((change) => [change.version, Number(change.price), change.active, change.by]);

    expect(await history('service_id', (await stored('services', pack)).id)).toEqual([
      [1, 99900, false, administrator],
      [2, 99900, true, administrator],
      [3, 123456, true, administrator],
      [4, 123456, false, administrator],
    ]);
    // The refused switch left no row.
    expect(await history('addon_id', (await stored('addons', addon)).id)).toEqual([
      [1, 15000, false, administrator],
      [2, 15000, true, administrator],
      [3, 15000, false, administrator],
    ]);
  });
});

test('a save over someone else’s change is refused, and what was typed stays', async ({ page }) => {
  const name = names.next('Stale add-on');
  const item = await saveAddon('admin', name, 20000);
  await asAdmin(page);
  await page.goto(`/admin/services/add-ons/edit/${item.code}`);
  await expect(box(page, 'Price in pesos')).toHaveValue('200.00');
  await box(page, 'Name').fill(`${name} typed`);
  await box(page, 'Price in pesos').fill('333.25');
  await box(page, 'Description (optional)').fill('Typed before the other change.');

  // Another administrator, between opening and saving.
  await saveAddon('owner', name, 45000, item);

  const refused = page.waitForResponse('**/api/admin/addons/*');
  await button(page, 'Save').click();
  expect((await refused).status()).toBe(409);
  await expect(page.getByRole('alert').filter({ hasText: STALE })).toBeVisible();
  await expect(box(page, 'Name')).toHaveValue(`${name} typed`);
  await expect(box(page, 'Price in pesos')).toHaveValue('333.25');
  await expect(box(page, 'Description (optional)')).toHaveValue('Typed before the other change.');
  await expect(button(page, 'Save')).toHaveAttribute('aria-disabled', 'true');
  expect((await stored('addons', name)).price).toBe(45000);

  await button(page, 'Reload').click();
  await expect(box(page, 'Price in pesos')).toHaveValue('450.00');
  await expect(box(page, 'Name')).toHaveValue(name);
});

test('a name already used is refused on the Name field', async ({ page }) => {
  const name = names.next('Taken add-on');
  await saveAddon('admin', name, 20000);
  await asAdmin(page);
  await page.goto('/admin/services/add-ons/new');
  await page.getByRole('radio', { name: 'Massage' }).check();
  // Capitals do not make it another name.
  await box(page, 'Name').fill(name.toUpperCase());
  await box(page, 'Price in pesos').fill('10');
  const refused = page.waitForResponse('**/api/admin/addons');
  await button(page, 'Save').click();
  expect((await refused).status()).toBe(409);
  await expect(box(page, 'Name')).toHaveAttribute('aria-invalid', 'true');
  await expect(box(page, 'Name')).toHaveAccessibleDescription(
    'Another add-on already has this name.',
  );
  await expect(box(page, 'Name')).toBeFocused();
  await expect(box(page, 'Name')).toHaveValue(name.toUpperCase());
  await expect(box(page, 'Price in pesos')).toHaveValue('10');
  await stored('addons', name); // still one
});

test('reception has no Services link and is refused, with no catalogue data sent', async ({
  page,
}) => {
  const real = await read<{ name: string }>(
    'reading the real menu',
    `select name from app.services where slug !~ $1
     union select name from app.addons where code !~ $1`,
    [TEST_ITEM],
  );
  expect(real.length).toBeGreaterThan(0);
  // What the page asked for. The app's own files are the same for everyone.
  const answers: Promise<{ path: string; body: string }>[] = [];
  page.on('response', (response) => {
    if (!['fetch', 'xhr'].includes(response.request().resourceType())) return;
    const { pathname: path } = new URL(response.url());
    answers.push(
      response.text().then(
        (body) => ({ path, body }),
        () => ({ path, body: '' }),
      ),
    );
  });

  await page.goto('/sign-in');
  await signInForm(page, sharedEmail('reception'), testAccountPassword(), signOutButton(page));
  await page.waitForURL('**/reception');
  await expect(heading(page, 'Reception Today')).toBeVisible();
  const menu = page.getByRole('navigation', { name: 'Main' });
  await expect(menu.getByRole('link', { name: 'Today' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Services' })).toHaveCount(0);

  const home = page.waitForResponse('**/api/home/admin');
  const catalogue = page.waitForResponse('**/api/admin/catalogue');
  await page.goto('/admin/services');
  expect((await home).status()).toBe(403);
  expect((await catalogue).status()).toBe(403);
  await expect(heading(page, FORBIDDEN)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Services' })).toHaveCount(0);

  const seen = await Promise.all(answers);
  expect(seen.map((answer) => answer.path)).toContain('/api/admin/catalogue');
  const leaking = seen.filter(
    ({ path, body }) =>
      (path.startsWith('/api/') && /priceCentavos|"services"|"addons"/.test(body)) ||
      real.some(({ name }) => body.includes(name)),
  );
  // Paths only: a body could hold a token.
  expect(leaking.map((answer) => answer.path)).toEqual([]);

  const ended = page.waitForResponse('**/auth/v1/logout**');
  await page.goto('/reception');
  await signOutButton(page).click();
  await ended;
});

test('all six Services pages and a dialog break no security policy and raise no error', async ({
  page,
  watch,
}) => {
  const addon = await saveAddon('admin', names.next('Page add-on'), 20000);
  const service = await addService('admin', names.next('Page service'));
  await asAdmin(page);
  for (const [address, title] of [
    ['/admin/services', 'Services'],
    ['/admin/services/new', 'Add a service'],
    [`/admin/services/edit/${service.slug}`, `Edit ${service.name}`],
    ['/admin/services/add-ons', 'Add-ons'],
    ['/admin/services/add-ons/new', 'Add an add-on'],
    [`/admin/services/add-ons/edit/${addon.code}`, `Edit ${addon.name}`],
  ] as const) {
    await page.goto(address);
    await expect(heading(page, title), address).toBeVisible();
    await expect(button(page, 'Try again')).toHaveCount(0);
  }
  // Switching on, and the question before switching off.
  await page.goto(addonsFound(addon.name));
  await button(page, `Switch on ${addon.name}`).click();
  await button(page, `Switch off ${addon.name}`).click();
  await expect(dialog(page)).toBeVisible();
  await button(page, 'Keep add-on').click();
  expect(watch.violations).toEqual([]);
});
