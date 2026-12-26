import { rule } from './hours-data.ts';
import {
  asAdmin,
  button,
  cell,
  count,
  link,
  month,
  NEW_YEAR,
  openHours,
  rows,
  sideways,
  TITLE,
} from './hours-helpers.ts';
import { expect, heading, test } from './stand-ins.ts';

test.use({ viewport: { width: 1280, height: 900 } });

const LOAD_ERROR = 'We could not complete that request.';
/** One of each kind of day, in the week of New Year. */
const WEEK = () => [
  rule(1, { startsOn: '2027-01-01', reason: "New Year's Day" }),
  rule(2, {
    type: 'special_hours',
    startsOn: '2027-01-02',
    startTime: '15:00',
    endTime: '20:00',
    reason: 'Fiesta',
  }),
  rule(3, {
    type: 'partial_closure',
    startsOn: '2027-01-03',
    startTime: '16:00',
    endTime: '18:00',
    reason: 'Staff meeting',
  }),
  // Outside the open hours: no effect.
  rule(4, {
    type: 'partial_closure',
    startsOn: '2027-01-04',
    startTime: '08:00',
    endTime: '09:00',
    reason: 'Delivery',
  }),
];

test('AC-11 the usual hours and gap', async ({ page, world }) => {
  world.hours.usual = { version: 4, opensAt: '15:00', closesAt: '24:00', cleaningGapMinutes: 1 };
  await asAdmin(page);
  await openHours(page);
  await expect(page.getByText('Every day, 3:00 PM to 12:00 AM', { exact: true })).toBeVisible();
  await expect(page.getByText('Cleaning gap: 1 minute', { exact: true })).toBeVisible();
  await expect(link(page, 'Change usual hours')).toHaveAttribute('href', '/admin/hours/usual');
  await expect(cell(page, '2026-12-26')).toContainText('3:00 PM to 12:00 AM');
});

test('AC-28 the calendar starts on Sunday and says each state in words', async ({
  page,
  world,
}) => {
  world.hours.rules = WEEK();
  await asAdmin(page);
  await openHours(page, '?month=2027-01');
  const table = page.getByRole('table', { name: 'Opening hours, January 2027' });
  await expect(table.getByRole('columnheader')).toHaveText(
    ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
      (day) => new RegExp(day),
    ),
  );
  // January 2027 starts on a Friday.
  const first = table.locator('tbody tr').first().locator('td');
  await expect(first).toHaveCount(7);
  await expect(first.nth(5)).toHaveAttribute('data-date', '2027-01-01');

  await expect(cell(page, '2027-01-01')).toContainText("Closed");
  await expect(cell(page, '2027-01-01')).toContainText("New Year's Day");
  await expect(cell(page, '2027-01-02')).toContainText('Special');
  await expect(cell(page, '2027-01-02')).toContainText('3:00 PM to 8:00 PM');
  await expect(cell(page, '2027-01-03')).toContainText('Part closed');
  await expect(cell(page, '2027-01-03')).toContainText('1:00 PM to 4:00 PM');
  await expect(cell(page, '2027-01-03')).toContainText('6:00 PM to 11:00 PM');
  await expect(cell(page, '2027-01-04')).toContainText('Open');
  await expect(cell(page, '2027-01-04')).not.toContainText('Delivery');
  await expect(
    cell(page, '2027-01-03').getByText(
      'Sunday, January 3, 2027. Part closed. Open 1:00 PM to 4:00 PM and 6:00 PM to 11:00 PM. Reason: Staff meeting.',
      { exact: true },
    ),
  ).toBeAttached();
  await expect(cell(page, '2027-01-01').locator('[aria-hidden="true"]')).toContainText('Closed');
  await expect(cell(page, '2027-01-01')).not.toHaveAttribute('tabindex');
  await expect(table.locator('a, button')).toHaveCount(0);
});

test('AC-28 today and past days', async ({ page }) => {
  await asAdmin(page);
  await openHours(page);
  await expect(month(page, 'December 2026')).toBeVisible();
  await expect(cell(page, '2026-12-26')).toHaveAttribute('aria-current', 'date');
  await expect(cell(page, '2026-12-26')).toContainText('Today');
  await expect(cell(page, '2026-12-25')).toContainText('Friday, December 25, 2026. Past.');
  await expect(cell(page, '2026-12-25').locator('[aria-hidden="true"]')).toHaveText('25');
});

test('AC-28 phone: letters, a key and the list of changed days', async ({ page, world }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  world.hours.rules = [
    ...WEEK(),
    rule(5, { startsOn: '2027-01-05', endsOn: '2027-01-07', reason: 'Repairs' }),
  ];
  await asAdmin(page);
  await openHours(page, '?month=2027-01');
  for (const [date, letter] of [['01', 'C'], ['02', 'S'], ['03', 'P'], ['04', '']] as const) {
    await expect(cell(page, `2027-01-${date}`).locator('[aria-hidden="true"]')).toHaveText(
      `${Number(date)}${letter}`,
    );
    expect((await cell(page, `2027-01-${date}`).boundingBox())!.height).toBeGreaterThanOrEqual(52);
  }
  await expect(
    page.getByText(
      'C Closed. P Part closed. S Special hours. Days with no letter are open 1:00 PM to 11:00 PM.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Changed days in January 2027' })).toBeVisible();
  await expect(page.locator('.changed-days li')).toHaveText([
    `${NEW_YEAR}Closed. New Year's Day`,
    'Saturday, January 2, 2027Special. 3:00 PM to 8:00 PM. Fiesta',
    'Sunday, January 3, 2027Part closed. 1:00 PM to 4:00 PM and 6:00 PM to 11:00 PM. Staff meeting',
    'Tuesday, January 5, 2027 to Thursday, January 7, 2027Closed. Repairs',
  ]);
  await button(page, 'Next month').click();
  await expect(page.getByText('No changed days this month.')).toBeVisible();
});

test('AC-20 months go forward without limit and never back past this one', async ({
  page,
  world,
}) => {
  world.hours.rules = [rule(1, { startsOn: '2026-12-26', endsOn: null, reason: 'Renovation' })];
  await asAdmin(page);
  await openHours(page);
  const previous = button(page, 'Previous month');
  await expect(previous).toHaveAttribute('aria-disabled', 'true');
  await expect(button(page, 'This month')).toHaveCount(0);
  await previous.click({ force: true });
  await expect(month(page, 'December 2026')).toBeVisible();

  // 150 days ahead is in May 2027.
  for (const name of ['January', 'February', 'March', 'April', 'May']) {
    await button(page, 'Next month').click();
    await expect(month(page, `${name} 2027`)).toBeVisible();
    await expect(button(page, 'Next month')).toBeFocused();
  }
  await expect(cell(page, '2027-05-25')).toContainText('Renovation');
  await expect(page).toHaveURL(/\/admin\/hours\?month=2027-05$/);
  await button(page, 'This month').click();
  await expect(month(page, 'December 2026')).toBeFocused();
  await expect(page).toHaveURL(/\/admin\/hours$/);
  await expect(button(page, 'This month')).toHaveCount(0);
});

test('AC-28 a new month never shows the old month, and a late answer is dropped', async ({
  page,
  world,
}) => {
  world.hours.rules = WEEK();
  await asAdmin(page);
  await openHours(page);
  const release = world.hours.hold('days');
  await button(page, 'Next month').click();
  // The old month stays whole until the new one is here.
  await expect(month(page, 'December 2026')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Opening hours, December 2026' })).toBeVisible();
  await expect(cell(page, '2026-12-26')).toBeAttached();
  await button(page, 'Next month').click();
  release();
  await expect(month(page, 'February 2027')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Opening hours, February 2027' })).toBeVisible();
  await expect(cell(page, '2027-02-01')).toBeAttached();
  await expect(cell(page, '2027-01-01')).toHaveCount(0);
});

test('a month answered late is dropped', async ({ page, world }) => {
  await asAdmin(page);
  await openHours(page);
  const release = world.hours.hold('2027-01');
  await button(page, 'Next month').click();
  await button(page, 'Next month').click();
  await expect(month(page, 'February 2027')).toBeVisible();
  const late = page.waitForResponse((r) => r.url().endsWith('month=2027-01'));
  release();
  await (await late).finished();
  await page.waitForTimeout(300);
  await expect(month(page, 'February 2027')).toBeVisible();
  await expect(cell(page, '2027-01-01')).toHaveCount(0);
});

const hoursReads = (reads: string[]) => reads.filter((read) => read === '/api/admin/hours').length;

test('AC-27 midnight passes: the hours are read again, once', async ({ page, world }) => {
  world.hours.rules = [rule(1, { startsOn: '2026-12-26', reason: 'Holiday' })];
  await asAdmin(page);
  await openHours(page);
  await expect(button(page, 'Remove Closed, Saturday, December 26, 2026')).toBeVisible();
  world.hours.today = '2026-12-27';
  await button(page, 'Next month').click();
  await expect(rows(page)).toContainText(['Past']);
  await button(page, 'Next month').click();
  await expect(month(page, 'February 2027')).toBeVisible();
  expect(hoursReads(world.hours.reads)).toBe(2);
});

test('AC-27 two answers that keep disagreeing on today do not loop', async ({ page, world }) => {
  world.hours.daysToday = '2026-12-27';
  await asAdmin(page);
  await openHours(page);
  await expect.poll(() => hoursReads(world.hours.reads)).toBe(2);
  await page.waitForTimeout(500);
  expect(hoursReads(world.hours.reads)).toBe(2);
});

test('"Next month" stops at December 2099, the last month the server answers for', async ({
  page,
}) => {
  await asAdmin(page);
  await openHours(page, '?month=2099-11');
  const next = button(page, 'Next month');
  await next.click();
  await expect(month(page, 'December 2099')).toBeVisible();
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await next.click({ force: true });
  await expect(month(page, 'December 2099')).toBeVisible();
  await openHours(page, '?month=2100-01');
  await expect(month(page, 'December 2026')).toBeVisible();
});

test('AC-28 a leap day, and a year edge', async ({ page, world }) => {
  world.hours.rules = [
    rule(1, { startsOn: '2028-02-29', reason: 'Leap day' }),
    rule(2, { startsOn: '2027-12-31', endsOn: '2028-01-01', reason: 'New year break' }),
  ];
  await asAdmin(page);
  await openHours(page, '?month=2028-02');
  await expect(cell(page, '2028-02-29')).toContainText('Tuesday, February 29, 2028. Closed.');
  await expect(page.locator('td[data-date^="2028-02"]')).toHaveCount(29);
  await openHours(page, '?month=2027-12');
  await expect(cell(page, '2027-12-31')).toContainText('New year break');
  await button(page, 'Next month').click();
  await expect(month(page, 'January 2028')).toBeVisible();
  await expect(cell(page, '2028-01-01')).toContainText('New year break');
});

for (const zone of ['America/Los_Angeles', 'Pacific/Auckland', 'Pacific/Kiritimati']) {
  test.describe(`a device in ${zone}`, () => {
    test.use({ timezoneId: zone });

    test(`AC-27 today and the dates are the server's (${zone})`, async ({ page, world }) => {
      // The device clock is years out as well.
      await page.clock.setFixedTime(new Date('2020-06-15T23:30:00Z'));
      world.hours.today = '2027-01-01';
      world.hours.rules = [rule(1, { startsOn: '2027-01-01', reason: 'Holiday' })];
      await asAdmin(page);
      await openHours(page);
      await expect(month(page, 'January 2027')).toBeVisible();
      await expect(cell(page, '2027-01-01')).toContainText(`${NEW_YEAR}, today. Closed.`);
      await expect(rows(page).first()).toContainText(NEW_YEAR);
      await expect(rows(page).first()).toContainText('Now');
      await link(page, 'Add change').first().click();
      const first = page.getByLabel('First date', { exact: true });
      await expect(first).toHaveAttribute('min', '2027-01-01');
      await first.fill('2027-01-02');
      await expect(page.getByText('Saturday, January 2, 2027', { exact: true })).toBeVisible();
    });
  });
}

test('AC-14 AC-26 the list: order, words, status and actions', async ({ page, world }) => {
  world.hours.rules = [
    rule(1, { startsOn: '2026-12-01', reason: 'Long over' }),
    rule(2, { startsOn: '2026-12-20', endsOn: null, reason: 'Running' }),
    rule(3, {
      type: 'special_hours',
      startsOn: '2027-01-01',
      endsOn: '2027-01-02',
      startTime: '18:00',
      endTime: '24:00',
      reason: 'Night',
    }),
  ];
  await asAdmin(page);
  await openHours(page);
  await expect(count(page)).toHaveText('Showing 1 to 3 of 3 changes');
  await expect(rows(page)).toHaveText([/Running/, /Night/, /Long over/]);
  const table = page.getByRole('table', { name: 'Changes' });
  await expect(table.getByRole('columnheader')).toHaveText([
    'Dates',
    'Type',
    'Times',
    'Reason',
    'Status',
    'Actions',
  ]);
  await expect(rows(page).nth(0)).toContainText('From Sunday, December 20, 2026');
  await expect(rows(page).nth(0)).toContainText('Until further notice');
  await expect(rows(page).nth(0)).toContainText('All day');
  await expect(rows(page).nth(0)).toContainText('Now');
  await expect(rows(page).nth(1)).toContainText(`${NEW_YEAR} to Saturday, January 2, 2027`);
  await expect(rows(page).nth(1)).toContainText('Special hours');
  await expect(rows(page).nth(1)).toContainText('6:00 PM to 12:00 AM');
  await expect(rows(page).nth(1)).toContainText('Coming');
  await expect(rows(page).nth(2)).toContainText('Past');
  await expect(rows(page).nth(2).getByRole('button')).toHaveCount(0);
  await expect(
    button(page, 'End Closed, From Sunday, December 20, 2026, Until further notice'),
  ).toBeVisible();
  await expect(
    button(page, `Remove Special hours, ${NEW_YEAR} to Saturday, January 2, 2027`),
  ).toBeVisible();
});

test('AC-14 15 to a page, kept in the address with the month', async ({ page, world }) => {
  world.hours.rules = Array.from({ length: 17 }, (_, n) =>
    rule(n + 1, { startsOn: `2027-01-${String(n + 1).padStart(2, '0')}` }),
  );
  await asAdmin(page);
  await openHours(page, '?month=2027-01');
  await expect(count(page)).toHaveText('Showing 1 to 15 of 17 changes');
  await button(page, 'Next').click();
  await expect(count(page)).toHaveText('Showing 16 to 17 of 17 changes');
  await expect(count(page)).toBeFocused();
  await expect(page).toHaveURL(/\?month=2027-01&page=2$/);
  await page.reload();
  await expect(count(page)).toHaveText('Showing 16 to 17 of 17 changes');
  await expect(month(page, 'January 2027')).toBeVisible();
});

test('a month in the address that is past or not a month is ignored', async ({ page }) => {
  await asAdmin(page);
  for (const search of ['?month=2026-01', '?month=2027-13', '?month=x&page=-1']) {
    await openHours(page, search);
    await expect(month(page, 'December 2026')).toBeVisible();
  }
});

test('AC-31 no changes yet', async ({ page }) => {
  await asAdmin(page);
  await openHours(page);
  await expect(page.getByRole('heading', { name: 'No changes' })).toBeVisible();
  await expect(page.getByText('Dates you add appear here and on the calendar.')).toBeVisible();
  await expect(link(page, 'Add change')).toHaveCount(2);
  await expect(count(page)).toHaveCount(0);
});

test('AC-31 a load failure is never shown as empty or open', async ({ page, world }) => {
  world.hours.readFault = { status: 500, code: 'internal' };
  await asAdmin(page);
  await page.goto('/admin/hours');
  await expect(page.getByRole('alert')).toContainText(LOAD_ERROR);
  await expect(page.getByRole('alert')).toContainText('Reference code: 7KQ2M9XA');
  await expect(page).toHaveTitle(`Opening hours | ${TITLE}`);
  await expect(page.getByText('No changes')).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(link(page, 'Add change')).toHaveCount(0);
  await button(page, 'Try again').click();
  await expect(page.getByRole('alert')).toBeFocused();
  world.hours.readFault = 'offline';
  await button(page, 'Try again').click();
  await expect(page.getByRole('alert')).toContainText('Check your connection, then try again.');
  world.hours.readFault = null;
  await button(page, 'Try again').click();
  await expect(page.getByRole('table', { name: /^Opening hours/ })).toBeVisible();
  await expect(heading(page, 'Opening hours')).toBeFocused();
});

test('AC-31 a month that fails leaves the rest, with no days shown', async ({ page, world }) => {
  await asAdmin(page);
  await openHours(page);
  world.hours.daysFault = { status: 503, code: 'unavailable' };
  await button(page, 'Next month').click();
  await expect(month(page, 'January 2027')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(LOAD_ERROR);
  await expect(page.getByRole('table', { name: /^Opening hours/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No changes' })).toBeVisible();
  world.hours.daysFault = null;
  await button(page, 'Try again').click();
  await expect(page.getByRole('table', { name: 'Opening hours, January 2027' })).toBeVisible();
});

test('AC-28 loading shows no calendar, cards or empty text', async ({ page, world }) => {
  await asAdmin(page);
  const release = world.hours.hold('days');
  await page.goto('/admin/hours');
  await expect(page.getByText('Loading', { exact: true })).toBeVisible();
  await expect(heading(page, 'Opening hours')).toBeVisible();
  await expect(page.getByText(/Usual hours|No changes|Add change/)).toHaveCount(0);
  release();
  await expect(page.getByRole('table', { name: /^Opening hours/ })).toBeVisible();
});

for (const width of [320, 360, 768, 1024, 1280]) {
  test(`AC-33 nothing scrolls sideways at ${width} px`, async ({ page, world }) => {
    const long = 'Anunusuallylongreason'.repeat(12).slice(0, 255);
    world.hours.rules = [
      rule(1, { startsOn: '2026-12-27', reason: long }),
      ...WEEK().slice(1),
    ];
    await asAdmin(page);
    await page.setViewportSize({ width, height: 800 });
    await openHours(page);
    expect(await sideways(page)).toBe(0);
    await expect(page.getByRole('table', { name: 'Changes' })).toHaveCount(width >= 1024 ? 1 : 0);
    for (const address of ['/admin/hours/new', '/admin/hours/usual']) {
      await page.goto(address);
      await expect(button(page, address.endsWith('new') ? 'Add change' : 'Save')).toBeVisible();
      expect(await sideways(page)).toBe(0);
    }
  });
}

for (const width of [1024, 1280]) {
  test(`AC-33 a long reason leaves the other columns readable at ${width} px`, async ({
    page,
    world,
  }) => {
    const reason = 'The team is away for training. '.repeat(9).slice(0, 255).trim();
    const times = { startTime: '13:00', endTime: '14:00' };
    world.hours.rules = [
      rule(1, { startsOn: '2026-12-27', type: 'partial_closure', ...times, reason }),
    ];
    await asAdmin(page);
    await page.setViewportSize({ width, height: 800 });
    await openHours(page);
    expect(await sideways(page)).toBe(0);
    // Type, "Closed part of day", and Times, "1:00 PM to 2:00 PM": two lines at the most.
    for (const column of [0, 1]) {
      const lines = await rows(page).first().locator('td').nth(column).evaluate((cell) => {
        const text = document.createRange();
        text.selectNodeContents(cell);
        return new Set([...text.getClientRects()].map((box) => Math.round(box.top))).size;
      });
      expect(lines).toBeLessThanOrEqual(2);
    }
  });
}
