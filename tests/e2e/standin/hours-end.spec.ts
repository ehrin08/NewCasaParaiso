import { rule } from './hours-data.ts';
import {
  asAdmin,
  button,
  cell,
  count,
  dialog,
  NEW_YEAR,
  OUT_OF_DATE,
  openHours,
  rows,
  STALE,
  toast,
} from './hours-helpers.ts';
import { expect, test } from './stand-ins.ts';

test.use({ viewport: { width: 1280, height: 900 } });

const RUNNING = () => rule(1, { startsOn: '2026-12-20', endsOn: null, reason: 'Repairs' });
const COMING = () => rule(2, { startsOn: '2027-01-01', reason: "New Year's Day" });
const END = 'End Closed, From Sunday, December 20, 2026, Until further notice';
const REMOVE = `Remove Closed, ${NEW_YEAR}`;
const NOT_CONFIRMED =
  'We could not confirm that this was done. Check your connection, then try again.';

async function refused(page: import('@playwright/test').Page, title: string, message: string) {
  await expect(dialog(page)).toHaveAccessibleName(title);
  await expect(dialog(page).getByRole('alert')).toHaveText(message);
  await expect(dialog(page).getByRole('button').first()).toBeFocused();
}

test('AC-29 both ask first, and "Keep change" leaves it as it was', async ({ page, world }) => {
  world.hours.rules = [RUNNING(), COMING()];
  await asAdmin(page);
  await openHours(page);
  for (const [name, title, message] of [
    [
      END,
      'End this change?',
      'Closed, from Sunday, December 20, 2026: Repairs. Its last day becomes Friday, December 25, 2026, so it stops applying today. It stays in the list.',
    ],
    [
      REMOVE,
      'Remove this change?',
      `Closed, on ${NEW_YEAR}: New Year's Day. It will be taken off the list and calendar, and will no longer affect those dates.`,
    ],
  ] as const) {
    const opener = button(page, name);
    await opener.click();
    await expect(dialog(page)).toHaveAccessibleName(title);
    await expect(dialog(page)).toHaveAccessibleDescription(message);
    await expect(button(page, 'Keep change')).toBeFocused();
    await button(page, 'Keep change').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
  }
  expect(world.hours.saves).toEqual([]);
});

test('AC-24 ending keeps the change and reopens today', async ({ page, world }) => {
  world.hours.rules = [RUNNING()];
  await asAdmin(page);
  await openHours(page);
  await expect(cell(page, '2026-12-26')).toContainText('Closed');
  await button(page, END).click();
  const release = world.hours.hold();
  await button(page, 'End change').click();
  await expect(button(page, 'Ending...')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Ending...').click({ force: true });
  await page.keyboard.press('Escape');
  release();
  await expect(toast(page, 'Change ended.')).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await expect(count(page)).toBeFocused();
  await expect(rows(page)).toContainText(['Past']);
  await expect(rows(page).getByRole('button')).toHaveCount(0);
  await expect(cell(page, '2026-12-26')).toContainText('Open 1:00 PM to 11:00 PM');
  expect(world.hours.saves).toEqual([
    { method: 'POST', path: '/api/admin/hours/changes/1/end', body: {} },
  ]);
});

test('AC-25 removing the last change leaves focus on the empty title', async ({ page, world }) => {
  world.hours.rules = [COMING()];
  await asAdmin(page);
  await openHours(page, '?month=2027-01');
  await button(page, REMOVE).click();
  await button(page, 'Remove change').click();
  await expect(toast(page, 'Change removed.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No changes' })).toBeFocused();
  await expect(cell(page, '2027-01-01')).toContainText('Open 1:00 PM to 11:00 PM');
  expect(world.hours.saves).toEqual([
    { method: 'POST', path: '/api/admin/hours/changes/2/remove', body: {} },
  ]);
});

for (const act of ['end', 'remove'] as const) {
  test(`AC-30 ${act}: someone else did it first`, async ({ page, world }) => {
    world.hours.rules = [RUNNING(), COMING()];
    await asAdmin(page);
    await openHours(page);
    await button(page, act === 'end' ? END : REMOVE).click();
    world.hours.elsewhere(act, act === 'end' ? 1 : 2);
    await button(page, act === 'end' ? 'End change' : 'Remove change').click();
    await refused(page, 'Nothing was changed', STALE);
    await button(page, 'Reload').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(count(page)).toBeFocused();
    await expect(button(page, act === 'end' ? END : REMOVE)).toHaveCount(0);
  });
}

test('AC-30 midnight passed: no longer as shown, and nobody is blamed', async ({ page, world }) => {
  world.hours.rules = [COMING()];
  await asAdmin(page);
  await openHours(page);
  await button(page, REMOVE).click();
  world.hours.today = '2027-01-02';
  await button(page, 'Remove change').click();
  await refused(page, 'Nothing was changed', OUT_OF_DATE);
  await button(page, 'Close').click();
  await expect(dialog(page)).toHaveCount(0);
  expect(world.hours.rules).toHaveLength(1);
});

test('AC-30 a lost answer: trying again succeeds, and blames nobody', async ({ page, world }) => {
  world.hours.rules = [COMING()];
  await asAdmin(page);
  await openHours(page);
  await button(page, REMOVE).click();
  world.hours.saveFault = 'lost';
  await button(page, 'Remove change').click();
  await refused(page, 'Not confirmed', NOT_CONFIRMED);
  expect(world.hours.saves).toHaveLength(1);
  world.hours.saveFault = null;
  await button(page, 'Try again').click();
  await expect(toast(page, 'Change removed.')).toBeVisible();
});

for (const [status, code, message] of [
  [429, 'rate_limited', 'Too many requests were sent. Wait a little, then try again.'],
  [500, 'internal', 'We could not complete that request. Reference code: 7KQ2M9XA'],
] as const) {
  test(`AC-30 a lost answer, then ${status}: still not confirmed, and Close reads again`, async ({
    page,
    world,
  }) => {
    world.hours.rules = [COMING()];
    await asAdmin(page);
    await openHours(page);
    await button(page, REMOVE).click();
    world.hours.saveFault = 'lost';
    await button(page, 'Remove change').click();
    await refused(page, 'Not confirmed', NOT_CONFIRMED);
    world.hours.saveFault = { status, code };
    await button(page, 'Try again').click();
    await refused(page, 'Not confirmed', message);
    await button(page, 'Close').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'No changes' })).toBeFocused();
  });
}

test('a slow re-read that arrives after a newer save does not bring the old list back', async ({
  page,
  world,
}) => {
  world.hours.rules = [COMING(), rule(3, { startsOn: '2027-01-02', reason: 'Second' })];
  await asAdmin(page);
  await openHours(page);
  await button(page, REMOVE).click();
  world.hours.elsewhere('remove', 2);
  await button(page, 'Remove change').click();
  await refused(page, 'Nothing was changed', STALE);
  const release = world.hours.hold('read');
  await button(page, 'Reload').click();
  await expect(dialog(page)).toHaveCount(0);
  await button(page, 'Remove Closed, Saturday, January 2, 2027').click();
  await button(page, 'Remove change').click();
  await expect(page.getByRole('heading', { name: 'No changes' })).toBeVisible();
  const late = page.waitForResponse((r) => r.url().endsWith('/api/admin/hours'));
  release();
  await (await late).finished();
  await page.waitForTimeout(300);
  await expect(page.getByRole('heading', { name: 'No changes' })).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test('closing after a lost answer reads the list and calendar again', async ({ page, world }) => {
  world.hours.rules = [COMING()];
  await asAdmin(page);
  await openHours(page);
  await button(page, REMOVE).click();
  world.hours.saveFault = 'lost';
  await button(page, 'Remove change').click();
  await refused(page, 'Not confirmed', NOT_CONFIRMED);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No changes' })).toBeFocused();
});

test('a server failure says nothing was changed', async ({ page, world }) => {
  world.hours.rules = [COMING()];
  await asAdmin(page);
  await openHours(page);
  await button(page, REMOVE).click();
  world.hours.saveFault = { status: 500, code: 'internal' };
  await button(page, 'Remove change').click();
  await refused(
    page,
    'Nothing was changed',
    'We could not complete that request. Reference code: 7KQ2M9XA',
  );
  await button(page, 'Close').click();
  await expect(button(page, REMOVE)).toBeFocused();
});

test('a role changed meanwhile: 403 and nothing done', async ({ page, world }) => {
  world.hours.rules = [COMING()];
  await asAdmin(page);
  await openHours(page);
  await button(page, REMOVE).click();
  world.accounts.get('admin@casa-test.invalid')!.role = 'receptionist';
  await button(page, 'Remove change').click();
  await expect(
    page.getByRole('heading', { name: 'You do not have access to this page.' }),
  ).toBeVisible();
  await expect(page.getByText("New Year's Day")).toHaveCount(0);
  expect(world.hours.rules).toHaveLength(1);
});
