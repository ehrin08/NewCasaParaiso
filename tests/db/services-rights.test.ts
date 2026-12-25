// Who may reach the catalogue, asking Supabase directly (design 0004, sections 3 and 11;
// C-5 to C-13). The made-up items here are really saved, and removed by the clean-up.
import { beforeAll, describe, expect, test } from 'vitest';
import type { CatalogueAddon, CatalogueService } from '../../shared/api.ts';
import {
  attempt,
  changeAddon,
  changeService,
  fingerprint,
  newAddon,
  newService,
  rpc,
  saveAddonSql,
  saved,
  saveServiceSql,
  sharedId,
} from './catalogue.ts';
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
const tokens = new Map<string, string>();
const token = (key: string) => tokens.get(key)!;
let adminId: string;
let extra: CatalogueAddon;
let pack: CatalogueService;
let others: Awaited<ReturnType<typeof fingerprint>>;

beforeAll(async () => {
  adminId = await sharedId(suite.db, 'admin');
  others = await fingerprint(suite.db, { withoutTestItems: true });
  for (const key of PEOPLE) tokens.set(key, (await sharedSession(key)).token);
  const admin = token('admin');
  extra = await saved('save_addon', admin, newAddon(suite.itemName('Extra')));
  extra = await saved('set_addon_active', admin, {
    p_id: extra.id,
    p_version: extra.version,
    p_is_active: true,
  });
  pack = await saved(
    'save_service',
    admin,
    newService(suite.itemName('Pack'), { p_included_addon_ids: [extra.id] }),
  );
  pack = await saved('set_service_active', admin, {
    p_id: pack.id,
    p_version: pack.version,
    p_is_active: true,
  });
});

/** Each of the five functions, asked in every way that would tell something about the data. */
const calls = (): [string, object][] => {
  const missing = { p_id: -1, p_version: 1, p_is_active: false };
  const old = { p_version: 999 };
  return [
    ['get_admin_catalogue', {}],
    ['save_service', newService(suite.itemName('New'))],
    ['save_service', newService(suite.itemName('Gone'), { p_id: -1, p_version: 1 })],
    ['save_service', changeService(pack, old)],
    ['save_service', newService(pack.name)],
    ['save_addon', newAddon(suite.itemName('New'))],
    ['save_addon', newAddon(suite.itemName('Gone'), { p_id: -1, p_version: 1 })],
    ['save_addon', changeAddon(extra, old)],
    ['save_addon', newAddon(extra.name)],
    ['save_addon', changeAddon(extra, { p_duration_minutes: 30 })],
    ['set_service_active', missing],
    ['set_service_active', { p_id: pack.id, p_version: 999, p_is_active: false }],
    ['set_service_active', { p_id: pack.id, p_version: pack.version, p_is_active: false }],
    ['set_addon_active', missing],
    ['set_addon_active', { p_id: extra.id, p_version: 999, p_is_active: false }],
    // Would be addon_in_use for an administrator.
    ['set_addon_active', { p_id: extra.id, p_version: extra.version, p_is_active: false }],
  ];
};

const forbidden = (detail = 'forbidden') => ({
  status: 403,
  body: expect.objectContaining({ code: 'PT403', details: detail, hint: null }),
});

async function everyCallIsRefused(bearer: string, detail?: string) {
  const before = await fingerprint(suite.db);
  for (const [name, args] of calls()) {
    expect(await rpc(name, bearer, args), name).toEqual(forbidden(detail));
  }
  expect(await fingerprint(suite.db)).toEqual(before);
}

describe('refused roles always get the same answer, and nothing changes (C-8 to C-10)', () => {
  test.each(REFUSED)('%s', async (key) => {
    await everyCallIsRefused(token(key));
  });
});

test.each([
  ['no token', undefined],
  ['a bad token', 'not.a.token'],
])('%s is refused with 401 (C-11)', async (_name, bad) => {
  const before = await fingerprint(suite.db);
  for (const [name, args] of calls()) {
    expect((await rpc(name, bad, args)).status, name).toBe(401);
  }
  expect(await fingerprint(suite.db)).toEqual(before);
});

test.each(['owner', 'admin'])('%s may read the catalogue (C-7)', async (key) => {
  const answer = await rpc('get_admin_catalogue', token(key), {});
  expect(answer.status).toBe(200);
});

test('the owner may save and switch too (C-7)', async () => {
  let item = await saved<CatalogueService>(
    'save_service',
    token('owner'),
    newService(suite.itemName('Owner')),
  );
  item = await saved('save_service', token('owner'), changeService(item, { p_price_centavos: 1 }));
  item = await saved('set_service_active', token('owner'), {
    p_id: item.id,
    p_version: item.version,
    p_is_active: true,
  });
  expect(item).toMatchObject({ version: 3, isActive: true, priceCentavos: 1 });
});

describe('administrators who may no longer act (C-12, C-13)', () => {
  const setRole = (id: string, active: boolean) =>
    suite.db.query("update app.profiles set role = 'admin', is_active = $2 where id = $1", [
      id,
      active,
    ]);

  test('switched off after signing in', async () => {
    const account = await newAccount(suite);
    await setRole(account.id, true);
    const { token: bearer } = await session(account.email, account.password);
    expect((await rpc('get_admin_catalogue', bearer, {})).status).toBe(200);
    await setRole(account.id, false);
    await everyCallIsRefused(bearer, 'account_inactive');
  });

  test('not verified: no token can be had, so the claims are set directly', async () => {
    const account = await newAccount(suite, { verified: false });
    await setRole(account.id, true);
    const statements: [string, unknown[]][] = [
      ['select api.get_admin_catalogue()', []],
      saveServiceSql(newService(suite.itemName('Unverified')), 'api'),
      saveAddonSql(newAddon(suite.itemName('Unverified')), 'api'),
      ['select api.set_service_active(-1, 1, true)', []],
      ['select api.set_addon_active(-1, 1, true)', []],
    ];
    for (const [sql, values] of statements) {
      expect(await refusal(suite.db, 'authenticated', account.id, sql, values), sql).toEqual({
        code: 'PT403',
        detail: 'email_unverified',
      });
    }
  });
});

describe('broken direct calls by an administrator change nothing', () => {
  test('a left-out parameter finds no function', async () => {
    const before = await fingerprint(suite.db);
    const whole: [string, object][] = [
      ['save_service', newService(suite.itemName('Short'))],
      ['save_addon', newAddon(suite.itemName('Short'))],
      ['set_service_active', { p_id: pack.id, p_version: pack.version, p_is_active: false }],
      ['set_addon_active', { p_id: extra.id, p_version: extra.version, p_is_active: false }],
    ];
    for (const [name, args] of whole) {
      for (const key of Object.keys(args)) {
        const short = Object.fromEntries(Object.entries(args).filter(([other]) => other !== key));
        const answer = await rpc(name, token('admin'), short);
        expect(answer.status, `${name} without ${key}`).toBe(404);
      }
    }
    expect(await fingerprint(suite.db)).toEqual(before);
  });

  test.each([
    ['a null add-on list', '22023', { p_included_addon_ids: null }],
    ['51 add-ons', '22023', { p_included_addon_ids: Array.from({ length: 51 }, (_, i) => i + 1) }],
    ['a repeat', '22023', { p_included_addon_ids: [1, 1] }],
    ['a name of spaces', '23514', { p_name: '   ' }],
    ['a control character in the name', '23514', { p_name: 'a\u0001b' }],
    ['a direction character in the description', '23514', { p_description: 'a\u202Eb' }],
    ['a part of a centavo', '22P02', { p_price_centavos: 1.5 }],
    ['a part of an add-on id', '22P02', { p_included_addon_ids: [1.5] }],
  ])('%s', async (_name, code, over) => {
    const before = await fingerprint(suite.db);
    const args = { ...newService(suite.itemName('Broken')), ...over };
    const answer = await rpc('save_service', token('admin'), args);
    expect(answer).toMatchObject({ status: 400, body: { code } });
    expect(await fingerprint(suite.db)).toEqual(before);
  });

  test('a signed-in person really reaches the function as `authenticated`', async () => {
    const [sql, values] = saveServiceSql(newService(suite.itemName('Role')), 'api');
    await asRole(suite.db, 'authenticated', adminId, async () => {
      expect(await attempt(suite.db, sql, values)).toBe('allowed');
    });
  });
});

describe('the catalogue tables refuse everyone (C-5)', () => {
  const tables = ['services', 'addons', 'service_included_addons', 'catalogue_changes'];

  test.each(['anon', 'authenticated', 'service_role'] as const)('as the role %s', async (role) => {
    for (const table of tables) {
      const column = table === 'service_included_addons' ? 'service_id' : 'id';
      for (const sql of [
        `select * from app.${table}`,
        `insert into app.${table} default values`,
        `update app.${table} set ${column} = ${column} where false`,
        `delete from app.${table} where false`,
        `truncate app.${table}`,
      ]) {
        expect(await refusal(suite.db, role, adminId, sql), sql).toMatchObject({ code: '42501' });
      }
    }
  });

  test.each(['no token', ...PEOPLE])('through the data API: %s', async (key) => {
    // The filter matches no row, so nothing is harmed even if a table were open.
    for (const table of tables) {
      const column = table === 'service_included_addons' ? 'service_id' : 'id';
      for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
        for (const profile of ['api', 'public', 'app']) {
          const answer = await dataApi(`${table}?${column}=eq.-1`, {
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

test('no other item was touched', async () => {
  expect(await fingerprint(suite.db, { withoutTestItems: true })).toEqual(others);
});
