import {
  asAdmin,
  box,
  button,
  link,
  openHours,
  openUsual,
  STALE,
  TITLE,
  toast,
  UNCONFIRMED,
} from './hours-helpers.ts';
import { expect, heading, test } from './stand-ins.ts';

test.use({ viewport: { width: 1280, height: 900 } });

const ORDER = 'The closing time must be after the opening time.';
const GAP = 'Enter a gap from 0 to 120 minutes.';
const fixFirst = 'Fix the marked field to see what will happen.';

test('AC-11 AC-12 the current values, the choices and saving', async ({ page, world }) => {
  await asAdmin(page);
  await openHours(page);
  await link(page, 'Change usual hours').click();
  await expect(heading(page, 'Change usual hours')).toBeFocused();
  await expect(page).toHaveTitle(`Change usual hours | ${TITLE}`);
  await expect(
    page.getByText('Applies to every day from today, except where a change says otherwise.'),
  ).toBeVisible();
  await expect(box(page, 'Opening time')).toHaveValue('13:00');
  await expect(box(page, 'Closing time')).toHaveValue('23:00');
  await expect(box(page, 'Cleaning gap in minutes')).toHaveValue('15');
  await expect(box(page, 'Cleaning gap in minutes')).toHaveAttribute('inputmode', 'numeric');
  await expect(box(page, 'Closing time').locator('option').last()).toHaveText(
    '12:00 AM (midnight)',
  );
  await expect(box(page, 'Closing time')).toHaveAccessibleDescription('Midnight is the latest.');
  await box(page, 'Opening time').selectOption('15:00');
  await box(page, 'Closing time').selectOption('24:00');
  await expect(page.getByRole('status').filter({ hasText: 'The spa will be open' })).toHaveText(
    'The spa will be open from 3:00 PM to 12:00 AM (midnight) every day, with a cleaning gap of 15 minutes. Closures and special hours still apply.',
  );
  const release = world.hours.hold();
  await button(page, 'Save').click();
  await expect(button(page, 'Saving...')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Saving...').click({ force: true });
  release();
  await expect(toast(page, 'Usual hours saved.')).toBeVisible();
  await expect(link(page, 'Change usual hours')).toBeFocused();
  await expect(page.getByText('Every day, 3:00 PM to 12:00 AM')).toBeVisible();
  expect(world.hours.saves).toEqual([
    {
      method: 'PUT',
      path: '/api/admin/hours/usual',
      body: { version: 1, opensAt: '15:00', closesAt: '24:00', cleaningGapMinutes: 15 },
    },
  ]);
});

test('AC-12 AC-13 wrong values are marked and nothing is sent', async ({ page, world }) => {
  await asAdmin(page);
  await openUsual(page);
  await box(page, 'Closing time').selectOption('13:00');
  for (const gap of ['-1', '121', '7.5', '']) {
    await box(page, 'Cleaning gap in minutes').fill(gap);
    await button(page, 'Save').click();
    await expect(box(page, 'Closing time')).toBeFocused();
    await expect(box(page, 'Closing time')).toHaveAccessibleDescription(new RegExp(ORDER));
    await expect(box(page, 'Cleaning gap in minutes')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText(GAP)).toBeVisible();
  }
  await expect(page.getByText(fixFirst)).toBeVisible();
  expect(world.hours.saves).toEqual([]);
  for (const gap of ['0', '15', '120']) {
    await box(page, 'Cleaning gap in minutes').fill(gap);
    await expect(page.getByText(GAP)).toHaveCount(0);
  }
});

test('AC-31 a refusal from the server marks its field and keeps the values', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openUsual(page);
  await box(page, 'Opening time').selectOption('14:00');
  world.hours.saveFault = {
    status: 422,
    code: 'invalid',
    fields: { opensAt: 'Choose a time on the hour or half hour.' },
  };
  await button(page, 'Save').click();
  await expect(box(page, 'Opening time')).toBeFocused();
  await expect(page.getByText('Choose a time on the hour or half hour.')).toBeVisible();
  world.hours.saveFault = { status: 500, code: 'internal' };
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toContainText('Reference code: 7KQ2M9XA');
  await expect(box(page, 'Opening time')).toHaveValue('14:00');
});

test('AC-32 a lost answer: nothing repeats by itself, and pressing again is safe', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openUsual(page);
  await box(page, 'Opening time').selectOption('14:00');
  world.hours.saveFault = 'lost';
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toHaveText(new RegExp(UNCONFIRMED));
  await expect(box(page, 'Opening time')).toHaveValue('14:00');
  expect(world.hours.saves).toHaveLength(1);
  world.hours.saveFault = null;
  await button(page, 'Save').click();
  await expect(toast(page, 'Usual hours saved.')).toBeVisible();
  expect(world.hours.saves.map((one) => one.body.version)).toEqual([1, 1]);
  expect(world.hours.usual.version).toBe(2);
});

test('AC-30 two sessions: the second save is refused until reloaded', async ({
  page,
  context,
  world,
}) => {
  await asAdmin(page);
  await openUsual(page);
  const other = await context.newPage();
  await openUsual(other);
  await box(page, 'Opening time').selectOption('14:00');
  await button(page, 'Save').click();
  await expect(toast(page, 'Usual hours saved.')).toBeVisible();

  await box(other, 'Opening time').selectOption('16:00');
  await button(other, 'Save').click();
  await expect(other.getByRole('alert')).toContainText(STALE);
  await expect(other.getByText('Reloading replaces what you typed.')).toBeVisible();
  await expect(box(other, 'Opening time')).toHaveValue('16:00');
  await expect(button(other, 'Save')).toHaveAttribute('aria-disabled', 'true');
  await button(other, 'Save').click({ force: true });
  expect(world.hours.saves).toHaveLength(2);
  expect(world.hours.usual.opensAt).toBe('14:00');
  await button(other, 'Reload').click();
  await expect(box(other, 'Opening time')).toHaveValue('14:00');
  await expect(heading(other, 'Change usual hours')).toBeFocused();
  await expect(other.getByRole('alert')).toHaveCount(0);
  await box(other, 'Opening time').selectOption('16:00');
  await button(other, 'Save').click();
  await expect(toast(other, 'Usual hours saved.')).toBeVisible();
  expect(world.hours.saves.at(-1)!.body.version).toBe(2);
});

test('AC-32 leaving during a save: the late answer changes nothing on the next page', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openUsual(page);
  await box(page, 'Opening time').selectOption('14:00');
  const release = world.hours.hold();
  await button(page, 'Save').click();
  await link(page, 'Cancel').click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Services' }).click();
  await expect(heading(page, 'Services')).toBeFocused();
  const late = page.waitForResponse((r) => r.url().endsWith('/api/admin/hours/usual'));
  release();
  await (await late).finished();
  await page.waitForTimeout(300);
  await expect(heading(page, 'Services')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/services$/);
  await expect(page.getByText('Usual hours saved.')).toHaveCount(0);
});

// Without a lost answer, the message is the one of the two-sessions test above.
test('AC-30 after a lost answer, a refusal blames nobody', async ({ page, world }) => {
  await asAdmin(page);
  await openUsual(page);
  await box(page, 'Opening time').selectOption('14:00');
  world.hours.saveFault = 'lost';
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toContainText(UNCONFIRMED);
  world.hours.saveFault = null;
  await box(page, 'Opening time').selectOption('15:00');
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toContainText(
    'The usual hours are no longer as shown. Reload and check.',
  );
  await expect(page.getByRole('alert')).not.toContainText('Someone else');
  await button(page, 'Reload').click();
  await expect(box(page, 'Opening time')).toHaveValue('14:00');
  await expect(heading(page, 'Change usual hours')).toBeFocused();
});

test('AC-31 loading and load failure show no empty fields', async ({ page, world }) => {
  await asAdmin(page);
  world.hours.readFault = 'offline';
  await page.goto('/admin/hours/usual');
  await expect(page.getByRole('alert')).toContainText('Check your connection, then try again.');
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(link(page, 'Back to opening hours')).toBeVisible();
  world.hours.readFault = null;
  await button(page, 'Try again').click();
  await expect(box(page, 'Opening time')).toHaveValue('13:00');
});

test('the browser warns about unsaved changes only', async ({ page }) => {
  await asAdmin(page);
  await openUsual(page);
  const warns = () =>
    page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  expect(await warns()).toBe(false);
  await box(page, 'Cleaning gap in minutes').fill('20');
  expect(await warns()).toBe(true);
  await box(page, 'Cleaning gap in minutes').fill('15');
  expect(await warns()).toBe(false);
  await box(page, 'Opening time').selectOption('14:00');
  await link(page, 'Cancel').click();
  await expect(heading(page, 'Opening hours')).toBeFocused();
  expect(await warns()).toBe(false);
});
