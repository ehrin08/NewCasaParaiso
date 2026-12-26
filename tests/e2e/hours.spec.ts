// The Opening hours screens: the built app, our Worker and casa-test together (design 0005,
// sections 7 and 11). casa-test holds the spa's REAL hours, so:
//  - the usual hours are never saved: a save is only sent with the stored values and a
//    version that is not the stored one, so that it is refused;
//  - the only dated change saved is a part-day closure from 12:00 to 12:30 AM on a date
//    about 700 days ahead, checked to alter no open time first, and removed again.
// `guardWrites` stops any other write from the pages before it leaves the browser.
import type { Page, Route } from '@playwright/test';
import { apiSettings, sharedEmail } from '../../scripts/lib/accounts.ts';
import { testAccountPassword } from '../../scripts/lib/test-password.ts';
import { SESSION_KEY } from '../../src/auth/session.ts';
import { databaseTime, madeUpNames, profileId, read } from './casa-catalogue.ts';
import { removeHours } from './casa-hours.ts';
import { openDb, reach } from './casa-test.ts';
import { expect, heading, signInForm, signOutButton, test } from './browser.ts';

const STALE = 'Someone else changed this. Reload and check before saving again.';
const FORBIDDEN = 'You do not have access to this page.';
const UNCONFIRMED_SAVE =
  'We could not confirm that this was saved. Check your connection, then try again.';
const UNCONFIRMED_DONE =
  'We could not confirm that this was done. Check your connection, then try again.';
const CLOSED_ANYWAY = 'The spa is already closed at that time.';
/** No stored version is this high, so a save with it is always refused (design 0005, 11). */
const NEVER_STORED = 2147483647;

const names = madeUpNames();
let startedAt: Date;
type State = Awaited<ReturnType<ReturnType<Page['context']>['storageState']>>;
let adminState: State | undefined;

test.beforeAll(async () => {
  const db = await openDb();
  try {
    startedAt = await databaseTime(db);
  } finally {
    await db.end();
  }
});

const tokenOf = (state: State) => {
  const stored = state.origins
    .flatMap((origin) => origin.localStorage)
    .find((entry) => entry.name === SESSION_KEY);
  return stored && (JSON.parse(stored.value) as { access_token: string }).access_token;
};

async function endSession(state: State | undefined) {
  const token = state && tokenOf(state);
  if (!token) return;
  const { url, publishableKey } = apiSettings();
  await reach('signing out', () =>
    fetch(`${url}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
    }),
  );
}

test.afterAll(async () => {
  if (startedAt) {
    const db = await openDb();
    try {
      // The safety net: each test removes its own through the screens.
      await removeHours(db, { startedAt, run: names.run });
    } finally {
      await db.end().catch(() => {});
    }
  }
  await endSession(adminState);
});

// --- The database as it is. Reads only. ---

interface Usual {
  version: number;
  opens: string;
  closes: string;
  gap: number;
}

async function storedUsual(): Promise<Usual> {
  const rows = await read<Usual>(
    'reading the usual hours',
    `select version, left(opens_at::text, 5) as opens, left(closes_at::text, 5) as closes,
            turnaround_minutes as gap from app.settings where id = 1`,
  );
  return rows[0]!;
}

const manilaToday = async () =>
  (await read<{ day: string }>('reading today', 'select app.manila_today()::text as day'))[0]!.day;

const counts = async () =>
  (
    await read<{ rules: number; history: number }>(
      'counting',
      `select (select count(*)::int from app.operating_hour_rules) as rules,
              (select count(*)::int from app.hours_history) as history`,
    )
  )[0]!;

interface Day {
  day: string;
  state: string;
  open: { from: string; to: string }[];
  reasons: string[];
}

const openDays = (from: string, to: string) =>
  read<Day>(
    'reading the open days',
    `select o.day::text as day, o.state, o.reasons,
            coalesce((select json_agg(json_build_object(
                'from', to_char(lower(w) at time zone 'Asia/Manila', 'HH24:MI'),
                'to', case when (upper(w) at time zone 'Asia/Manila')::date > o.day then '24:00'
                           else to_char(upper(w) at time zone 'Asia/Manila', 'HH24:MI') end)
              order by w) from unnest(o.hours) as w), '[]') as open
     from app.open_days($1, $2) o order by o.day`,
    [from, to],
  );

// --- Words, written here and not taken from the app, so that the app is checked. ---

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const plus = (date: string, days: number) =>
  new Date(utc(date).getTime() + days * 86_400_000).toISOString().slice(0, 10);
const dateWords = (date: string) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(utc(date));
const monthWords = (month: string) =>
  new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    utc(`${month}-01`),
  );
function time(text: string) {
  const [hour, minute] = text.split(':').map(Number);
  const h = hour! % 24;
  return `${h % 12 || 12}:${String(minute).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
const range = (from: string, to: string) => `${time(from)} to ${time(to)}`;
const fullStop = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
function sentence(day: Day, today: string) {
  const parts = [`${dateWords(day.day)}${day.day === today ? ', today' : ''}.`];
  if (day.state === 'closed') parts.push('Closed.');
  if (day.state === 'special') parts.push('Special.');
  if (day.state === 'part_closed') parts.push('Part closed.');
  if (day.state !== 'closed') {
    parts.push(`Open ${day.open.map((r) => range(r.from, r.to)).join(' and ')}.`);
  }
  if (day.state !== 'open') parts.push(`Reason: ${fullStop(day.reasons.join('; '))}`);
  return parts.join(' ');
}
const lastOfMonth = (month: string) => {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year!, number!, 0)).toISOString().slice(0, 10);
};

// --- The browser ---

async function asAdmin(page: Page) {
  if (adminState) return page.context().setStorageState(adminState);
  await page.goto('/sign-in');
  await signInForm(page, sharedEmail('admin'), testAccountPassword(), signOutButton(page));
  await page.waitForURL('**/admin');
  adminState = await page.context().storageState();
}

const box = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const toast = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const dialog = (page: Page) => page.getByRole('dialog');
const cell = (page: Page, date: string) => page.locator(`td[data-date="${date}"]`);
const summary = (page: Page) =>
  page.getByRole('region', { name: 'What will happen' }).getByRole('status');

interface Allowed {
  /** The one date and reason a change may be added with. */
  add?: { date: string; reason: string };
}

/**
 * Stops any write that could alter the real hours. Registered first, so routes added later
 * by a test run before it and must themselves pass on with `fallback`.
 */
async function guardWrites(page: Page, allowed: Allowed) {
  const stopped: string[] = [];
  await page.route('**/api/admin/hours/**', async (route: Route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fallback();
    const path = new URL(request.url()).pathname;
    const body = request.postDataJSON() as Record<string, unknown>;
    let safe = false;
    if (path === '/api/admin/hours/usual') {
      const now = await storedUsual();
      safe =
        body.version === NEVER_STORED &&
        body.opensAt === now.opens &&
        body.closesAt === now.closes &&
        body.cleaningGapMinutes === now.gap;
    } else if (path === '/api/admin/hours/changes') {
      safe =
        body.type === 'partial_closure' &&
        body.startsOn === allowed.add?.date &&
        body.endsOn === allowed.add?.date &&
        body.startTime === '00:00' &&
        body.endTime === '00:30' &&
        body.reason === allowed.add?.reason;
    } else {
      const id = Number(/\/changes\/(\d+)\/remove$/.exec(path)?.[1]);
      if (id) {
        const rows = await read<{ reason: string }>(
          'reading a change',
          'select reason from app.operating_hour_rules where id = $1',
          [id],
        );
        // No row: a repeat of a removal that the server has already done.
        safe = rows.every((row) => row.reason === allowed.add?.reason);
      }
    }
    if (safe) return route.fallback();
    stopped.push(`${request.method()} ${path}`);
    return route.abort('blockedbyclient');
  });
  return stopped;
}

/** True only if adding this change would leave the date exactly as open as it is. */
async function changesNothing(date: string, reason: string) {
  const db = await openDb();
  try {
    const admin = await profileId('admin');
    const hours = async () =>
      JSON.stringify(
        (await db.query('select state, hours::text as h, reasons from app.open_days($1, $1)', [date]))
          .rows,
      );
    await db.query('begin');
    try {
      await db.query('select app.lock_hours()');
      const before = await hours();
      await db.query(
        `insert into app.operating_hour_rules
           (request_key, type, starts_on, ends_on, start_time, end_time, reason, created_by)
         values (gen_random_uuid(), 'partial_closure', $1, $1, '00:00', '00:30', $2, $3)`,
        [date, reason, admin],
      );
      return before === (await hours());
    } finally {
      await db.query('rollback');
    }
  } finally {
    await db.end().catch(() => {});
  }
}

test.describe('on a device far from Manila', () => {
  // 18 hours behind, so the device's date differs from Manila's for most of the day (AC-27).
  test.use({ timezoneId: 'Pacific/Pago_Pago', viewport: { width: 1280, height: 900 } });

  test('an administrator sees the real usual hours and this month as the database has them', async ({
    page,
  }) => {
    const usual = await storedUsual();
    const today = await manilaToday();
    const month = today.slice(0, 7);
    const days = await openDays(today, lastOfMonth(month));
    const { rules } = await counts();

    await asAdmin(page);
    const stopped = await guardWrites(page, {});
    await page.goto('/admin');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Opening hours' }).click();
    await expect(heading(page, 'Opening hours')).toBeVisible();

    await expect(
      page.getByText(`Every day, ${range(usual.opens, usual.closes)}`, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(`Cleaning gap: ${usual.gap} minute${usual.gap === 1 ? '' : 's'}`, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: monthWords(month) })).toBeVisible();
    await expect(page.getByRole('table', { name: `Opening hours, ${monthWords(month)}` })).toBeVisible();
    await expect(page.locator(`td[data-date^="${month}"]`)).toHaveCount(
      Number(lastOfMonth(month).slice(8)),
    );

    for (const day of days) {
      await expect(cell(page, day.day).locator('.visually-hidden')).toHaveText(sentence(day, today));
      for (const open of day.open) {
        await expect(cell(page, day.day).locator('[aria-hidden="true"]')).toContainText(
          range(open.from, open.to),
        );
      }
    }
    await expect(cell(page, today)).toHaveAttribute('aria-current', 'date');
    for (let date = `${month}-01`; date < today; date = plus(date, 1)) {
      await expect(cell(page, date).locator('.visually-hidden')).toHaveText(
        `${dateWords(date)}. Past.`,
      );
    }
    if (rules === 0) await expect(page.getByRole('heading', { name: 'No changes' })).toBeVisible();
    else {
      await expect(page.getByRole('status').filter({ hasText: /^Showing/ })).toContainText(
        `of ${rules} change`,
      );
    }
    expect(stopped).toEqual([]);
  });
});

test('a change is added, seen and removed, with the hint, lost answers and the dialog', async ({
  page,
  watch,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const usual = await storedUsual();
  const today = await manilaToday();
  const date = plus(today, 700);
  const month = date.slice(0, 7);
  const reason = names.next('QA browser');
  const [before] = await openDays(date, date);
  // The closure must be wholly outside the open time, on the real hours as they are.
  expect(
    before!.open.every((r) => r.from >= '00:30'),
    `The spa is open just after midnight on ${date}; pick another date. Nothing was saved.`,
  ).toBe(true);
  expect(await changesNothing(date, reason), 'it would alter real open times').toBe(true);

  await asAdmin(page);
  const stopped = await guardWrites(page, { add: { date, reason } });
  const stored = () =>
    read<{ id: number; by: string }>(
      'reading the made-up change',
      'select id::int as id, created_by as by from app.operating_hour_rules where reason = $1',
      [reason],
    );
  let posts = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/admin/hours/changes')) posts += 1;
  });

  await test.step('the three pages open', async () => {
    for (const [address, title] of [
      ['/admin/hours', 'Opening hours'],
      ['/admin/hours/usual', 'Change usual hours'],
      ['/admin/hours/new', 'Add a change'],
    ] as const) {
      await page.goto(address);
      await expect(heading(page, title), address).toBeVisible();
      await expect(button(page, 'Try again')).toHaveCount(0);
    }
  });

  await test.step('the form, and the part-closure hint from the real server (AC-37)', async () => {
    await radio(page, 'Closed part of day').check();
    await box(page, 'First date').fill(date);
    // Inside the open hours: no hint. Nothing is submitted with these times.
    const asked = page.waitForResponse('**/api/admin/hours/part-closure?*');
    const inside = before!.open[0];
    if (inside) {
      await box(page, 'Closed from').selectOption(inside.from);
      await box(page, 'Closed until').selectOption(inside.to);
      expect(await (await asked).json()).toEqual({ closesOpenTime: true });
      await expect(summary(page)).toContainText(dateWords(date));
      await expect(summary(page)).not.toContainText(CLOSED_ANYWAY);
    }
    await box(page, 'Closed from').selectOption('00:00');
    await box(page, 'Closed until').selectOption('00:30');
    await expect(summary(page)).toContainText(
      `The spa will be closed from 12:00 AM to 12:30 AM on ${dateWords(date)}.`,
    );
    await expect(summary(page)).toContainText(CLOSED_ANYWAY);
    await box(page, 'Reason').fill(reason);
  });

  await test.step('the first answer is lost; pressing twice more adds nothing (AC-32)', async () => {
    let lose = true;
    await page.route('**/api/admin/hours/changes', async (route) => {
      if (!lose) return route.fallback();
      lose = false;
      // The guard's own conditions, because fetch does not go through it.
      const body = route.request().postDataJSON() as Record<string, unknown>;
      expect([body.startsOn, body.endsOn, body.startTime, body.endTime]).toEqual([
        date, date, '00:00', '00:30',
      ]);
      expect((await route.fetch()).status()).toBe(201);
      return route.abort('internetdisconnected');
    });
    await button(page, 'Add change').click();
    await expect(page.getByRole('alert')).toContainText(UNCONFIRMED_SAVE);
    expect(await stored()).toHaveLength(1);
    await button(page, 'Add change').dblclick();
    await expect(toast(page, 'Change added.')).toBeVisible();
    expect(posts).toBe(2);
    const rows = await stored();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.by).toBe(await profileId('admin'));
  });

  const name = `Remove Closed part of day, ${dateWords(date)}`;
  const listRow = page.locator('.changes tbody tr').filter({ hasText: reason });

  await test.step('it is seen in the list and the calendar, after a reload too (AC-14)', async () => {
    await page.goto(`/admin/hours?month=${month}`);
    await expect(listRow.locator('th')).toHaveText(dateWords(date));
    await expect(listRow.locator('td')).toHaveText([
      'Closed part of day',
      '12:00 AM to 12:30 AM',
      reason,
      'Coming',
      new RegExp('^Remove'),
    ]);
    // Outside the open hours, so the day reads exactly as before.
    await expect(cell(page, date).locator('.visually-hidden')).toHaveText(sentence(before!, today));
    expect(await openDays(date, date)).toEqual([before]);
  });

  await test.step('"Keep change" leaves it (AC-29)', async () => {
    await button(page, name).click();
    await expect(dialog(page)).toHaveAccessibleName('Remove this change?');
    await expect(button(page, 'Keep change')).toBeFocused();
    await button(page, 'Keep change').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(button(page, name)).toBeFocused();
    expect(await stored()).toHaveLength(1);
  });

  await test.step('removed, with the first answer lost (AC-25, AC-30)', async () => {
    let lose = true;
    await page.route('**/api/admin/hours/changes/*/remove', async (route) => {
      if (!lose) return route.fallback();
      lose = false;
      const [row] = await stored();
      expect(route.request().url()).toContain(`/changes/${row!.id}/remove`);
      expect((await route.fetch()).status()).toBe(200);
      return route.abort('internetdisconnected');
    });
    await button(page, name).click();
    await button(page, 'Remove change').click();
    await expect(dialog(page).getByRole('alert')).toHaveText(UNCONFIRMED_DONE);
    await button(page, 'Try again').click();
    await expect(toast(page, 'Change removed.')).toBeVisible();
    await expect(dialog(page)).toHaveCount(0);
    await expect(listRow).toHaveCount(0);
    expect(await stored()).toHaveLength(0);
    await page.reload();
    await expect(page.getByRole('table', { name: /^Opening hours, / })).toBeVisible();
    await expect(page.getByText(reason)).toHaveCount(0);
  });

  expect(await storedUsual()).toEqual(usual);
  expect(stopped).toEqual([]);
  expect(watch.violations).toEqual([]);
});

test('usual hours saved over another version are refused and not altered (AC-30, AC-31)', async ({
  page,
}) => {
  const usual = await storedUsual();
  const before = await counts();
  await asAdmin(page);
  const stopped = await guardWrites(page, {});
  // What the person typed is swapped for the stored values and a version that cannot match.
  await page.route('**/api/admin/hours/usual', (route) =>
    route.fallback({
      postData: JSON.stringify({
        version: NEVER_STORED,
        opensAt: usual.opens,
        closesAt: usual.closes,
        cleaningGapMinutes: usual.gap,
      }),
    }),
  );
  await page.goto('/admin/hours/usual');
  await expect(box(page, 'Opening time')).toHaveValue(usual.opens);
  await expect(box(page, 'Closing time')).toHaveValue(usual.closes);
  await expect(box(page, 'Cleaning gap in minutes')).toHaveValue(String(usual.gap));
  const typed = String(usual.gap === 25 ? 35 : 25);
  await box(page, 'Cleaning gap in minutes').fill(typed);

  const answered = page.waitForResponse('**/api/admin/hours/usual');
  await button(page, 'Save').click();
  expect((await answered).status()).toBe(409);
  await expect(page.getByRole('alert')).toContainText(STALE);
  await expect(box(page, 'Cleaning gap in minutes')).toHaveValue(typed);
  await expect(button(page, 'Save')).toHaveAttribute('aria-disabled', 'true');
  expect(await storedUsual()).toEqual(usual);
  expect(await counts()).toEqual(before);

  await button(page, 'Reload').click();
  await expect(box(page, 'Cleaning gap in minutes')).toHaveValue(String(usual.gap));
  await expect(heading(page, 'Change usual hours')).toBeFocused();
  expect(stopped).toEqual([]);
});

/** A request straight to the built Worker. Only the status and body come back. */
async function ask(token: string | undefined, method: string, path: string, body?: object) {
  const answer = await reach('asking the Worker', () =>
    fetch(`http://localhost:4173/api/admin/hours${path}`, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    }),
  );
  return { status: answer.status, text: await answer.text() };
}

/** Every request, each made so that it could alter nothing even if it were allowed. */
async function everyRequest() {
  const usual = await storedUsual();
  const today = await manilaToday();
  const yesterday = plus(today, -1);
  return [
    ['GET', ''],
    ['GET', `/days?month=${today.slice(0, 7)}`],
    ['GET', `/part-closure?from=${today}&start=00:00&end=00:30`],
    [
      'PUT',
      '/usual',
      {
        version: NEVER_STORED,
        opensAt: usual.opens,
        closesAt: usual.closes,
        cleaningGapMinutes: usual.gap,
      },
    ],
    // A past date, which the database refuses for anyone.
    [
      'POST',
      '/changes',
      {
        requestKey: crypto.randomUUID(),
        type: 'partial_closure',
        startsOn: yesterday,
        endsOn: yesterday,
        startTime: '00:00',
        endTime: '00:30',
        reason: names.next('Never saved'),
      },
    ],
    ['POST', '/changes/9007199254740991/end', {}],
    ['POST', '/changes/9007199254740991/remove', {}],
  ] as [string, string, object?][];
}

test('wrong values, and no sign-in, are refused by the built Worker', async ({ page }) => {
  const before = await counts();
  const usual = await storedUsual();
  await asAdmin(page);
  const token = tokenOf(adminState!)!;
  const requests = await everyRequest();

  for (const [method, path, body] of requests) {
    for (const bad of [undefined, 'not.a.token']) {
      expect((await ask(bad, method, path, body)).status, `${method} ${path}`).toBe(401);
    }
  }
  const save = requests[3]![2]!;
  for (const [over, field] of [
    [{ closesAt: '01:00', opensAt: '13:00' }, 'closesAt'],
    [{ opensAt: '13:15' }, 'opensAt'],
    [{ cleaningGapMinutes: -1 }, 'cleaningGapMinutes'],
    [{ cleaningGapMinutes: 121 }, 'cleaningGapMinutes'],
    [{ cleaningGapMinutes: 7.5 }, 'cleaningGapMinutes'],
    [{ cleaningGapMinutes: null }, 'cleaningGapMinutes'],
  ] as const) {
    const answer = await ask(token, 'PUT', '/usual', { ...save, ...over });
    expect(answer.status, JSON.stringify(over)).toBe(422);
    expect(Object.keys(JSON.parse(answer.text).error.fields), JSON.stringify(over)).toContain(field);
  }

  const change = requests[4]![2] as Record<string, unknown>;
  const today = await manilaToday();
  const tooFar = plus(today, 740);
  for (const [over, field] of [
    [{}, 'startsOn'],
    [{ startsOn: tooFar, endsOn: tooFar }, 'startsOn'],
    [{ startsOn: plus(today, 700), endsOn: plus(today, 699) }, 'endsOn'],
    [{ reason: '   ' }, 'reason'],
    [{ reason: 'a'.repeat(256) }, 'reason'],
    [{ startTime: '15:15' }, 'startTime'],
    [{ endTime: '00:00' }, 'endTime'],
  ] as const) {
    const answer = await ask(token, 'POST', '/changes', { ...change, ...over });
    expect(answer.status, field).toBe(422);
    expect(Object.keys(JSON.parse(answer.text).error.fields), field).toContain(field);
  }
  for (const path of ['/days?month=2025-12', '/days?month=today', '/part-closure?from=infinity&start=00:00&end=00:30']) {
    expect((await ask(token, 'GET', path)).status, path).toBe(400);
  }
  expect(await storedUsual()).toEqual(usual);
  expect(await counts()).toEqual(before);
});

test('reception has no Opening hours link, gets 403 on every request and no data', async ({
  page,
}) => {
  const before = await counts();
  const usual = await storedUsual();
  const answers: Promise<{ path: string; body: string }>[] = [];
  page.on('response', (response) => {
    if (!['fetch', 'xhr'].includes(response.request().resourceType())) return;
    const { pathname: path } = new URL(response.url());
    if (!path.startsWith('/api/')) return;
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
  await expect(menu.getByRole('link', { name: 'Opening hours' })).toHaveCount(0);

  for (const address of ['/admin/hours', '/admin/hours/usual', '/admin/hours/new']) {
    const hours = page.waitForResponse('**/api/admin/hours');
    await page.goto(address);
    expect((await hours).status(), address).toBe(403);
    await expect(heading(page, FORBIDDEN)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Opening hours' })).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
  }
  const data = /opensAt|closesAt|cleaningGapMinutes|lastDate|"changes"|"days"|closesOpenTime/;
  const seen = await Promise.all(answers);
  expect(seen.filter(({ body }) => data.test(body)).map(({ path }) => path)).toEqual([]);

  const token = tokenOf(await page.context().storageState())!;
  for (const [method, path, body] of await everyRequest()) {
    const answer = await ask(token, method, path, body);
    expect(answer.status, `${method} ${path}`).toBe(403);
    expect(data.test(answer.text), `${method} ${path}`).toBe(false);
  }
  expect(await storedUsual()).toEqual(usual);
  expect(await counts()).toEqual(before);

  const ended = page.waitForResponse('**/auth/v1/logout**');
  await page.goto('/reception');
  await signOutButton(page).click();
  await ended;
});
