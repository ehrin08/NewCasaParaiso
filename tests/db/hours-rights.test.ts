// Who may reach the opening hours, directly and through Supabase's data API (design 0005,
// sections 4 and 11; R20, AC-2 to AC-9). Calls that could save are made inside a
// transaction that is rolled back. Through the data API, where a success would stay, every
// call is one that saves nothing even if the role check were broken.
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, test } from 'vitest';
import { attempt, rpc, sharedId } from './catalogue.ts';
import {
  addArgs,
  callSql,
  harmless,
  insertRule,
  newChange,
  plus,
  rolledBack,
  storedUsual,
  today,
} from './hours.ts';
import {
  asRole,
  dataApi,
  newAccount,
  refusal,
  session,
  sharedSession,
  useSuite,
} from './helpers.ts';

const suite = useSuite();

const PEOPLE = ['owner', 'admin', 'reception', 'therapist', 'customer'] as const;
const REFUSED = ['reception', 'therapist', 'customer'] as const;
const ids = new Map<string, string>();
const tokens = new Map<string, string>();
let now: string;

beforeAll(async () => {
  for (const key of PEOPLE) {
    ids.set(key, await sharedId(suite.db, key));
    tokens.set(key, (await sharedSession(key)).token);
  }
  now = await today(suite.db);
});

/** Every function, asked in every way that would tell something about the data. */
async function directCalls(started: number, coming: number): Promise<[string, object][]> {
  const { version, opens, closes, gap } = await storedUsual(suite.db);
  const usual = {
    p_version: version,
    p_opens_at: opens,
    p_closes_at: closes,
    p_turnaround_minutes: gap,
  };
  const range = {
    p_starts_on: plus(now, 5),
    p_ends_on: plus(now, 5),
    p_start_time: '16:00',
    p_end_time: '18:00',
  };
  return [
    ['get_opening_hours', {}],
    ['get_opening_days', { p_month: `${now.slice(0, 7)}-01` }],
    ['get_opening_days', { p_month: null }],
    ['check_part_closure', range],
    ['check_part_closure', { ...range, p_starts_on: null }],
    ['save_usual_hours', usual],
    ['save_usual_hours', { ...usual, p_version: 999999 }],
    ['add_hour_rule', newChange(plus(now, 40))],
    ['add_hour_rule', newChange(plus(now, -1))],
    ['end_hour_rule', { p_id: started }],
    ['end_hour_rule', { p_id: -1 }],
    ['remove_hour_rule', { p_id: coming }],
    ['remove_hour_rule', { p_id: -1 }],
  ];
}

/** Runs each call as `role` with the person's claims, on made-up changes, then rolls back. */
async function direct(role: string, person: string, check: (name: string, answer: unknown) => void) {
  await rolledBack(suite.db, ids.get('admin')!, async () => {
    const rule = (from: number) =>
      insertRule(suite.db, ids.get('admin')!, {
        type: 'closed',
        startsOn: plus(now, from),
        endsOn: null,
      });
    const calls = await directCalls(await rule(-3), await rule(3));
    await suite.db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: person }),
    ]);
    await suite.db.query(`set local role ${role}`);
    for (const [name, args] of calls) {
      check(name, await attempt(suite.db, ...callSql(name, args, 'api')));
    }
  });
}

describe('called directly in the database', () => {
  test.each(REFUSED)('%s: every call refused the same way (AC-4 to AC-6, AC-9)', async (key) => {
    await direct('authenticated', ids.get(key)!, (name, answer) =>
      expect(answer, name).toEqual({ code: 'PT403', detail: 'forbidden' }),
    );
  });

  test('a claim with no profile', async () => {
    await direct('authenticated', randomUUID(), (name, answer) =>
      expect(answer, name).toEqual({ code: 'PT403', detail: 'no_profile' }),
    );
  });

  test.each(['anon', 'service_role'])('the role %s may run none (AC-7)', async (role) => {
    await direct(role, ids.get('admin')!, (name, answer) =>
      expect(answer, name).toEqual({ code: '42501' }),
    );
  });

  test.each(['owner', 'admin'])('%s may read and save (AC-3)', async (key) => {
    await rolledBack(suite.db, ids.get(key)!, async () => {
      await suite.db.query('set local role authenticated');
      const run = async (name: string, args: object = {}) => {
        const [sql, values] = callSql(name, args, 'api');
        return (await suite.db.query(sql, values)).rows[0].item;
      };
      const hours = await run('get_opening_hours');
      await run('get_opening_days', { p_month: `${now.slice(0, 7)}-01` });
      await run('check_part_closure', {
        p_starts_on: now,
        p_ends_on: null,
        p_start_time: '16:00',
        p_end_time: '18:00',
      });
      await run('save_usual_hours', {
        p_version: hours.usual.version,
        p_opens_at: '14:00',
        p_closes_at: '24:00',
        p_turnaround_minutes: 0,
      });
      const added = await run('add_hour_rule', newChange(plus(now, 3)));
      await run('remove_hour_rule', { p_id: added.changes[0].id });
      // A started change has to be written by the owner of the tables.
      await suite.db.query('reset role');
      const started = await insertRule(suite.db, ids.get('admin')!, {
        type: 'closed',
        startsOn: plus(now, -3),
        endsOn: null,
      });
      await suite.db.query('set local role authenticated');
      const ended = await run('end_hour_rule', { p_id: started });
      expect(ended.changes).toMatchObject([{ id: started, endsOn: plus(now, -1) }]);
    });
  });

  test.each([
    'select app.manila_today()',
    "select app.manila_range(current_date, '13:00', '14:00')",
    'select * from app.open_days(current_date, current_date)',
    'select app.lock_hours()',
    'select app.opening_hours_json()',
    "select app.require_own_repeat(1, 'update')",
  ])('nobody may run the helper: %s', async (sql) => {
    for (const role of ['anon', 'authenticated', 'service_role'] as const) {
      expect(await refusal(suite.db, role, ids.get('admin')!, sql), role).toMatchObject({
        code: '42501',
      });
    }
  });
});

const TABLES = ['settings', 'operating_hour_rules', 'hours_history'];

describe('the tables refuse everyone (AC-2, AC-34)', () => {
  test.each(['anon', 'authenticated', 'service_role'] as const)('as the role %s', async (role) => {
    for (const table of TABLES) {
      for (const sql of [
        `select * from app.${table}`,
        `insert into app.${table} default values`,
        `update app.${table} set id = id where false`,
        `delete from app.${table} where false`,
        `truncate app.${table}`,
      ]) {
        expect(await refusal(suite.db, role, ids.get('admin')!, sql), sql).toMatchObject({
          code: '42501',
        });
      }
    }
  });

  test.each(['no token', ...PEOPLE])('through the data API: %s', async (key) => {
    // The filter matches no row, so nothing is harmed even if a table were open.
    for (const table of TABLES) {
      for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
        for (const profile of ['api', 'public', 'app']) {
          const answer = await dataApi(`${table}?id=eq.-1`, {
            method,
            profile,
            token: tokens.get(key),
            body: method === 'POST' || method === 'PATCH' ? {} : undefined,
          });
          expect(answer.status, `${method} ${table} ${profile}`).toBeGreaterThanOrEqual(400);
        }
      }
    }
  });
});

/** Nothing here saves even for an administrator: a stale version, a past date, no such id. */
async function harmlessCalls(): Promise<[string, object][]> {
  const { opens, closes, gap } = await storedUsual(suite.db);
  return [
    ['get_opening_hours', {}],
    ['get_opening_days', { p_month: `${now.slice(0, 7)}-01` }],
    ['check_part_closure', { p_starts_on: now, p_ends_on: null, p_start_time: '16:00', p_end_time: '18:00' }],
    [
      'save_usual_hours',
      {
        p_version: 2147483647,
        p_opens_at: opens,
        p_closes_at: closes,
        p_turnaround_minutes: gap,
      },
    ],
    ['add_hour_rule', addArgs(harmless(plus(now, -1), suite.itemName('Never saved')))],
    ['end_hour_rule', { p_id: -1 }],
    ['remove_hour_rule', { p_id: -1 }],
  ];
}

const forbidden = (detail = 'forbidden') => ({
  status: 403,
  body: expect.objectContaining({ code: 'PT403', details: detail, hint: null }),
});

const everything = async () =>
  (
    await suite.db.query(
      `select (select to_jsonb(s)::text from app.settings s) as settings,
              (select count(*)::int from app.operating_hour_rules) as rules,
              (select count(*)::int from app.hours_history) as history`,
    )
  ).rows[0];

async function everyCallIsRefused(token: string, detail?: string) {
  const before = await everything();
  for (const [name, args] of await harmlessCalls()) {
    expect(await rpc(name, token, args), name).toEqual(forbidden(detail));
  }
  expect(await everything()).toEqual(before);
}

describe('through the data API', () => {
  test.each(REFUSED)('%s is refused everything (AC-4 to AC-6)', async (key) => {
    await everyCallIsRefused(tokens.get(key)!);
  });

  test.each([
    ['no token', undefined],
    ['a bad token', 'not.a.token'],
  ])('%s is refused with 401 (AC-7)', async (_name, bad) => {
    const before = await everything();
    for (const [name, args] of await harmlessCalls()) {
      expect((await rpc(name, bad, args)).status, name).toBe(401);
    }
    expect(await everything()).toEqual(before);
  });

  test.each(['owner', 'admin'])('%s reaches every function (AC-3)', async (key) => {
    const answers: number[] = [];
    for (const [name, args] of await harmlessCalls()) {
      answers.push((await rpc(name, tokens.get(key), args)).status);
    }
    // Reads succeed; the four saves are refused for what was sent, not for who sent it.
    expect(answers).toEqual([200, 200, 200, 409, 422, 409, 409]);
  });

  test('a left-out parameter finds no function', async () => {
    for (const [name, args] of await harmlessCalls()) {
      for (const key of Object.keys(args)) {
        const short = Object.fromEntries(Object.entries(args).filter(([other]) => other !== key));
        const answer = await rpc(name, tokens.get('admin'), short);
        expect(answer.status, `${name} without ${key}`).toBe(404);
      }
    }
  });

  test('"24:00" is read as a time, and our refusals keep their status and reason', async () => {
    const change = await rpc(
      'add_hour_rule',
      tokens.get('admin'),
      addArgs({
        ...harmless(plus(now, -1), suite.itemName('Midnight')),
        startTime: '23:30',
        endTime: '24:00',
      }),
    );
    expect(change).toMatchObject({ status: 422, body: { code: 'PT422', details: 'past_date' } });
  });
});

describe('administrators who may no longer act (AC-8)', () => {
  const setRole = (id: string, active: boolean) =>
    suite.db.query("update app.profiles set role = 'admin', is_active = $2 where id = $1", [
      id,
      active,
    ]);

  test('switched off after signing in', async () => {
    const account = await newAccount(suite);
    await setRole(account.id, true);
    const { token } = await session(account.email, account.password);
    expect((await rpc('get_opening_hours', token, {})).status).toBe(200);
    await setRole(account.id, false);
    await everyCallIsRefused(token, 'account_inactive');
  });

  test('not verified: no token can be had, so the claims are set directly', async () => {
    const account = await newAccount(suite, { verified: false });
    await setRole(account.id, true);
    const calls = await directCalls(-1, -1);
    await asRole(suite.db, 'authenticated', account.id, async () => {
      for (const [name, args] of calls) {
        expect(await attempt(suite.db, ...callSql(name, args, 'api')), name).toEqual({
          code: 'PT403',
          detail: 'email_unverified',
        });
      }
    });
  });
});
