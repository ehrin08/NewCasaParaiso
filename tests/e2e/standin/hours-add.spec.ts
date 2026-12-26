import { rule } from './hours-data.ts';
import {
  asAdmin,
  box,
  button,
  link,
  month,
  NEW_YEAR,
  OUT_OF_DATE,
  openAdd,
  openHours,
  radio,
  rows,
  summary,
  TITLE,
  toast,
  UNCONFIRMED,
} from './hours-helpers.ts';
import { expect, heading, test } from './stand-ins.ts';

test.use({ viewport: { width: 1280, height: 900 } });

const MISSING = 'Choose the type, dates and times to see what will happen.';
const ALREADY =
  'This change was already added, before you edited it. Check the list, and end or remove it if it is wrong.';
const CLOSED_ANYWAY = 'The spa is already closed at that time.';

async function closedOn(page: import('@playwright/test').Page, date: string, reason = 'Holiday') {
  await radio(page, 'Closed').check();
  await box(page, 'First date').fill(date);
  await box(page, 'Reason').fill(reason);
}

test('AC-14 the form at first, and adding a closure', async ({ page, world }) => {
  await asAdmin(page);
  await openHours(page);
  await link(page, 'Add change').first().click();
  await expect(heading(page, 'Add a change')).toBeFocused();
  await expect(page).toHaveTitle(`Add a change | ${TITLE}`);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
  await expect(radio(page, 'That day only')).toBeChecked();
  await expect(radio(page, 'Closed')).toHaveAccessibleDescription('Closed all day.');
  await expect(box(page, 'First date')).toHaveValue('');
  await expect(box(page, 'First date')).toHaveAttribute('min', '2026-12-26');
  await expect(box(page, 'Last date')).toHaveCount(0);
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(box(page, 'Reason')).toHaveAccessibleDescription(
    'Customers will see this on closed dates. Do not include names or health details. A record is kept even if you remove the change.',
  );
  await expect(summary(page)).toHaveText(MISSING);

  await closedOn(page, '2027-01-01', "New Year's Day");
  await expect(page.getByText(NEW_YEAR, { exact: true })).toBeVisible();
  await expect(box(page, 'First date')).toHaveAccessibleDescription(NEW_YEAR);
  await expect(summary(page)).toHaveText(`The spa will be closed on ${NEW_YEAR}.`);
  await expect(page.getByText("Reason shown to customers: New Year's Day")).toBeVisible();
  await button(page, 'Add change').click();
  await expect(toast(page, 'Change added.')).toBeVisible();
  await expect(heading(page, 'Opening hours')).toBeFocused();
  await expect(month(page, 'January 2027')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/hours\?month=2027-01$/);
  await expect(rows(page)).toHaveText([/New Year's Day/]);
  expect(world.hours.saves).toEqual([
    {
      method: 'POST',
      path: '/api/admin/hours/changes',
      body: {
        requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
        type: 'closed',
        startsOn: '2027-01-01',
        endsOn: '2027-01-01',
        startTime: null,
        endTime: null,
        reason: "New Year's Day",
      },
    },
  ]);
});

test('AC-14 AC-17 special hours up to a date, and a part closure with no end', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openAdd(page);
  await radio(page, 'Special hours').check();
  await box(page, 'First date').fill('2027-01-01');
  await radio(page, 'Until a date').check();
  await expect(box(page, 'Last date')).toHaveAttribute('min', '2027-01-01');
  await box(page, 'Last date').fill('2027-01-03');
  await expect(box(page, 'Opening time')).toHaveValue('');
  await box(page, 'Opening time').selectOption('18:00');
  await box(page, 'Closing time').selectOption('24:00');
  await box(page, 'Reason').fill('Night');
  await expect(summary(page)).toHaveText(
    `The opening hours from ${NEW_YEAR} to Sunday, January 3, 2027 will be 6:00 PM to 12:00 AM (midnight), instead of the usual 1:00 PM to 11:00 PM. Any closure on the same dates still applies.`,
  );
  // Another type clears the times; another length clears the last date. Dates and reason stay.
  await radio(page, 'Closed part of day').check();
  await expect(box(page, 'Closed from')).toHaveValue('');
  await expect(box(page, 'Closed until')).toHaveValue('');
  await expect(box(page, 'Last date')).toHaveValue('2027-01-03');
  await radio(page, 'Until further notice').check();
  await expect(box(page, 'Last date')).toHaveCount(0);
  await radio(page, 'Until a date').check();
  await expect(box(page, 'Last date')).toHaveValue('');
  await radio(page, 'Until further notice').check();
  await expect(box(page, 'First date')).toHaveValue('2027-01-01');
  await expect(box(page, 'Reason')).toHaveValue('Night');
  await box(page, 'Closed from').selectOption('16:00');
  await box(page, 'Closed until').selectOption('18:00');
  await expect(summary(page)).toHaveText(
    `The spa will be closed from 4:00 PM to 6:00 PM each day from ${NEW_YEAR}, until further notice.`,
  );
  await button(page, 'Add change').click();
  await expect(toast(page, 'Change added.')).toBeVisible();
  expect(world.hours.saves[0]!.body).toMatchObject({
    type: 'partial_closure',
    endsOn: null,
    startTime: '16:00',
    endTime: '18:00',
  });
});

test('AC-15 AC-16 AC-17 AC-35 every wrong field is marked and nothing is sent', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openAdd(page);
  await button(page, 'Add change').click();
  await expect(radio(page, 'Closed')).toBeFocused();
  for (const message of ['Choose a type of change.', 'Choose the first date.', 'Enter a reason.']) {
    await expect(page.getByText(message)).toBeVisible();
  }

  await radio(page, 'Special hours').check();
  await radio(page, 'Until a date').check();
  await box(page, 'First date').fill('2026-12-25');
  await box(page, 'Reason').fill('   ');
  await button(page, 'Add change').click();
  await expect(box(page, 'First date')).toBeFocused();
  for (const message of [
    'Choose today or a later date.',
    'Choose the last date.',
    'Choose a start time.',
    'Choose an end time.',
    'Enter a reason.',
  ]) {
    await expect(page.getByText(message)).toBeVisible();
  }

  await box(page, 'First date').fill('2028-12-27');
  await box(page, 'Last date').fill('2028-12-28');
  await box(page, 'Opening time').selectOption('15:00');
  await box(page, 'Closing time').selectOption('15:00');
  await box(page, 'Reason').fill('a'.repeat(256));
  await button(page, 'Add change').click();
  await expect(page.getByText('Choose a date within the next two years.')).toHaveCount(2);
  await expect(page.getByText('The end time must be after the start time.')).toBeVisible();
  await expect(page.getByText('Use 255 characters or fewer.')).toBeVisible();

  await box(page, 'First date').fill('2027-01-05');
  await box(page, 'Last date').fill('2027-01-04');
  await button(page, 'Add change').click();
  await expect(page.getByText('The last date cannot be before the first date.')).toBeVisible();
  expect(world.hours.saves).toEqual([]);

  // Today and 255 characters are accepted.
  await box(page, 'First date').fill('2026-12-26');
  await box(page, 'Last date').fill('2028-12-26');
  await box(page, 'Closing time').selectOption('24:00');
  await box(page, 'Reason').fill('a'.repeat(255));
  await button(page, 'Add change').click();
  await expect(toast(page, 'Change added.')).toBeVisible();
});

test('AC-23 AC-31 overlapping special hours are refused and the values stay', async ({
  page,
  world,
}) => {
  world.hours.rules = [
    rule(1, {
      type: 'special_hours',
      startsOn: '2027-01-01',
      endsOn: null,
      startTime: '15:00',
      endTime: '20:00',
    }),
  ];
  await asAdmin(page);
  await openAdd(page);
  await radio(page, 'Special hours').check();
  await box(page, 'First date').fill('2027-02-01');
  await box(page, 'Opening time').selectOption('12:00');
  await box(page, 'Closing time').selectOption('20:00');
  await box(page, 'Reason').fill('Overlap');
  await button(page, 'Add change').click();
  await expect(page.getByRole('alert')).toContainText(
    'Special hours are already set on some of these dates. End or remove those first.',
  );
  await expect(box(page, 'Reason')).toHaveValue('Overlap');
  await expect(box(page, 'Opening time')).toHaveValue('12:00');
  // A closure over the same dates is accepted.
  await radio(page, 'Closed').check();
  await button(page, 'Add change').click();
  await expect(toast(page, 'Change added.')).toBeVisible();
});

test('AC-32 a double press makes one change', async ({ page, world }) => {
  await asAdmin(page);
  await openAdd(page);
  await closedOn(page, '2027-01-01');
  const release = world.hours.hold();
  await button(page, 'Add change').dblclick();
  await expect(button(page, 'Adding...')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Adding...').click({ force: true });
  await box(page, 'Reason').press('Enter');
  release();
  await expect(toast(page, 'Change added.')).toBeVisible();
  expect(world.hours.saves).toHaveLength(1);
  expect(world.hours.rules).toHaveLength(1);
});

test('AC-32 after a lost answer the same key is sent, and the next visit has a new one', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openAdd(page);
  await closedOn(page, '2027-01-01');
  world.hours.saveFault = 'lost';
  await button(page, 'Add change').click();
  await expect(page.getByRole('alert')).toContainText(UNCONFIRMED);
  await expect(page.getByRole('alert')).not.toContainText('Check the list of changes');
  expect(world.hours.saves).toHaveLength(1);
  world.hours.saveFault = null;
  await button(page, 'Add change').click();
  await expect(toast(page, 'Change added.')).toBeVisible();
  expect(world.hours.rules).toHaveLength(1);

  await link(page, 'Add change').first().click();
  await closedOn(page, '2027-01-02');
  await button(page, 'Add change').click();
  await expect(toast(page, 'Change added.')).toBeVisible();
  const keys = world.hours.saves.map((one) => one.body.requestKey);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

for (const [name, after, message] of [
  ['edited', 'edit', ALREADY],
  ['since removed', 'remove', OUT_OF_DATE],
] as const) {
  test(`AC-32 sent again after a lost answer, ${name}`, async ({ page, world }) => {
    await asAdmin(page);
    await openAdd(page);
    await closedOn(page, '2027-01-01');
    world.hours.saveFault = 'lost';
    await button(page, 'Add change').click();
    await expect(page.getByRole('alert')).toContainText(UNCONFIRMED);
    world.hours.saveFault = null;
    if (after === 'edit') await box(page, 'Reason').fill('Other words');
    else world.hours.elsewhere('remove', world.hours.rules[0]!.id);
    const rules = world.hours.rules.length;
    await button(page, 'Add change').click();
    await expect(page.getByRole('alert')).toContainText(message);
    expect(world.hours.rules).toHaveLength(rules);
    await button(page, 'Go to opening hours').click();
    await expect(heading(page, 'Opening hours')).toBeFocused();
  });
}

test('a date the server calls past is marked on its field', async ({ page, world }) => {
  await asAdmin(page);
  await openAdd(page);
  await closedOn(page, '2026-12-26');
  // Midnight passes in Manila while the form is open.
  world.hours.today = '2026-12-27';
  await button(page, 'Add change').click();
  await expect(page.getByText('Choose today or a later date.')).toBeVisible();
  await expect(box(page, 'First date')).toBeFocused();
  await expect(box(page, 'Reason')).toHaveValue('Holiday');
});

test('AC-37 the form says when the spa is closed at that time anyway', async ({ page, world }) => {
  world.hours.rules = [rule(1, { startsOn: '2027-01-01' })];
  await asAdmin(page);
  await openAdd(page);
  await radio(page, 'Closed part of day').check();
  await box(page, 'First date').fill('2027-01-01');
  await box(page, 'Closed from').selectOption('16:00');
  await box(page, 'Closed until').selectOption('18:00');
  await expect(summary(page)).toContainText(CLOSED_ANYWAY);
  await box(page, 'First date').fill('2027-01-02');
  await expect(summary(page)).toContainText('Saturday, January 2, 2027.');
  await expect(summary(page)).not.toContainText(CLOSED_ANYWAY);
  await box(page, 'Closed from').selectOption('08:00');
  await box(page, 'Closed until').selectOption('09:00');
  await expect(summary(page)).toContainText(CLOSED_ANYWAY);
  await box(page, 'Reason').fill('Early');
  await button(page, 'Add change').click();
  await expect(toast(page, 'Change added.')).toBeVisible();
});

test('AC-37 the question is best effort: late or failed, it says nothing and blocks nothing', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openAdd(page);
  await radio(page, 'Closed part of day').check();
  await box(page, 'First date').fill('2027-01-02');
  const release = world.hours.hold('part');
  await box(page, 'Closed from').selectOption('08:00');
  await box(page, 'Closed until').selectOption('09:00');
  await expect.poll(() => world.hours.reads.filter((r) => r.includes('part-closure'))).toHaveLength(1);
  // Changed before the answer: the old answer says nothing about the new times.
  await box(page, 'Closed until').selectOption('18:00');
  release();
  await expect.poll(() => world.hours.reads.filter((r) => r.includes('part-closure'))).toHaveLength(2);
  await expect(summary(page)).not.toContainText(CLOSED_ANYWAY);
  world.hours.partFault = { status: 500, code: 'internal' };
  await box(page, 'Closed until').selectOption('09:00');
  await expect.poll(() => world.hours.reads.filter((r) => r.includes('part-closure'))).toHaveLength(3);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(summary(page)).not.toContainText(CLOSED_ANYWAY);
  await box(page, 'Reason').fill('Early');
  await button(page, 'Add change').click();
  await expect(toast(page, 'Change added.')).toBeVisible();
});

test('AC-33 the whole form by keyboard', async ({ page, world }) => {
  await asAdmin(page);
  await openAdd(page);
  await page.keyboard.press('Tab');
  await expect(radio(page, 'Closed')).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await expect(radio(page, 'Special hours')).toBeChecked();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Tab');
  await expect(box(page, 'First date')).toBeFocused();
  // The browser's own date field. This headless browser cannot type into any date field,
  // so the value is set, and the keys carry on from there.
  await box(page, 'First date').fill('2027-01-01');
  // From the date field's parts and its picker button to "How long".
  for (let presses = 0; presses < 5; presses++) {
    await page.keyboard.press('Tab');
    if (await radio(page, 'That day only').evaluate((one) => one === document.activeElement)) break;
  }
  await expect(radio(page, 'That day only')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(box(page, 'Reason')).toBeFocused();
  await page.keyboard.type('Holiday');
  await page.keyboard.press('Enter');
  await expect(toast(page, 'Change added.')).toBeVisible();
  expect(world.hours.rules).toHaveLength(1);
});

test('unsaved changes, and nobody else is shown the draft', async ({ page, world }) => {
  await asAdmin(page);
  await openAdd(page);
  const warns = () =>
    page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  expect(await warns()).toBe(false);
  await box(page, 'Reason').fill('Draft words');
  expect(await warns()).toBe(true);
  await button(page, 'Sign out').click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await asAdmin(page, 'super_admin');
  await openAdd(page);
  await expect(box(page, 'Reason')).toHaveValue('');
  expect(world.hours.saves).toEqual([]);
});

test('leaving during a save: the late answer changes nothing on the next page', async ({
  page,
  world,
}) => {
  await asAdmin(page);
  await openAdd(page);
  await closedOn(page, '2027-01-01');
  const release = world.hours.hold();
  await button(page, 'Add change').click();
  await link(page, 'Cancel').click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Services' }).click();
  await expect(heading(page, 'Services')).toBeFocused();
  const late = page.waitForResponse((r) => r.url().endsWith('/api/admin/hours/changes'));
  release();
  await (await late).finished();
  await page.waitForTimeout(300);
  await expect(heading(page, 'Services')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/services$/);
  await expect(page.getByText('Change added.')).toHaveCount(0);
});

test('AC-31 load failure shows no empty form', async ({ page, world }) => {
  await asAdmin(page);
  world.hours.readFault = { status: 503, code: 'unavailable' };
  await page.goto('/admin/hours/new');
  await expect(page.getByRole('alert')).toContainText('Check your connection, then try again.');
  await expect(page.getByRole('radio')).toHaveCount(0);
  world.hours.readFault = null;
  await button(page, 'Try again').click();
  await expect(box(page, 'Reason')).toBeVisible();
});
