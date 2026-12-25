// What the catalogue database tests share (design 0004, section 11). Importing this touches
// nothing. Two ways to save:
//  - inside asRole(...), which always rolls back, so nothing is left even after a crash;
//  - really, through the data API, with a name from suite.itemName, which clean-up removes.
import { expect } from 'vitest';
import { TEST_ITEM } from '../../scripts/lib/catalogue-cleanup.ts';
import { sharedEmail } from '../../scripts/lib/accounts.ts';
import type { CatalogueAddon, CatalogueService, Category } from '../../shared/api.ts';
import { asRole, dataApi, requireSharedAccounts, type Suite } from './helpers.ts';

export type Db = Suite['db'];

export async function sharedId(db: Db, key: string): Promise<string> {
  await requireSharedAccounts(db);
  const { rows } = await db.query('select id from app.profiles where email = $1', [sharedEmail(key)]);
  return rows[0].id as string;
}

/**
 * Rolled back. It stays the owner login, so that the test can read and prepare the tables,
 * while require_role and the history see the claims of `userId`.
 */
export const asAdmin = <T>(db: Db, userId: string, work: () => Promise<T>) =>
  asRole(db, 'postgres', userId, work);

export interface Refusal {
  code?: string;
  detail?: string;
  /** The `names` the Worker reads. */
  names?: unknown;
}

/** One statement inside an open transaction. Its refusal is undone, so more can follow. */
export async function attempt(db: Db, text: string, values: unknown[] = []) {
  await db.query('savepoint casa_attempt');
  try {
    await db.query(text, values);
    await db.query('release savepoint casa_attempt');
    return 'allowed' as const;
  } catch (error) {
    await db.query('rollback to savepoint casa_attempt');
    const { code, detail, hint } = error as { code?: string; detail?: string; hint?: string };
    const ours = code?.startsWith('PT');
    return {
      code,
      ...(ours && detail ? { detail } : {}),
      ...(ours && hint ? { names: JSON.parse(hint) as unknown } : {}),
    } satisfies Refusal;
  }
}

export interface ServiceArgs {
  p_id: number | null;
  p_version: number | null;
  p_category: string | null;
  p_name: string | null;
  p_description: string | null;
  p_price_centavos: number | string | null;
  p_price_is_from: boolean | null;
  p_duration_minutes: number | null;
  p_includes_vip_room: boolean | null;
  p_included_addon_ids: (number | null)[] | null;
}

export interface AddonArgs {
  p_id: number | null;
  p_version: number | null;
  p_category: string | null;
  p_name: string | null;
  p_description: string | null;
  p_price_centavos: number | string | null;
  p_duration_minutes: number | null;
}

export const newService = (name: string, over: Partial<ServiceArgs> = {}): ServiceArgs => ({
  p_id: null,
  p_version: null,
  p_category: 'massage',
  p_name: name,
  p_description: null,
  p_price_centavos: 64950,
  p_price_is_from: false,
  p_duration_minutes: 60,
  p_includes_vip_room: false,
  p_included_addon_ids: [],
  ...over,
});

export const newAddon = (name: string, over: Partial<AddonArgs> = {}): AddonArgs => ({
  p_id: null,
  p_version: null,
  p_category: 'massage',
  p_name: name,
  p_description: null,
  p_price_centavos: 20000,
  p_duration_minutes: 0,
  ...over,
});

/** The same item sent back unchanged, at the version it has now. */
export const changeService = (
  s: CatalogueService,
  over: Partial<ServiceArgs> = {},
): ServiceArgs => ({
  p_id: s.id,
  p_version: s.version,
  p_category: s.category,
  p_name: s.name,
  p_description: s.description,
  p_price_centavos: s.priceCentavos,
  p_price_is_from: s.priceIsFrom,
  p_duration_minutes: s.durationMinutes,
  p_includes_vip_room: s.includesVipRoom,
  p_included_addon_ids: s.includedAddonIds,
  ...over,
});

export const changeAddon = (a: CatalogueAddon, over: Partial<AddonArgs> = {}): AddonArgs => ({
  p_id: a.id,
  p_version: a.version,
  p_category: a.category,
  p_name: a.name,
  p_description: a.description,
  p_price_centavos: a.priceCentavos,
  p_duration_minutes: a.durationMinutes,
  ...over,
});

const SERVICE_KEYS = Object.keys(newService('')) as (keyof ServiceArgs)[];
const ADDON_KEYS = Object.keys(newAddon('')) as (keyof AddonArgs)[];
const list = (count: number) => Array.from({ length: count }, (_, i) => `$${i + 1}`).join(', ');

/** `[sql, values]` for attempt() or db.query(). */
export const saveServiceSql = (args: ServiceArgs, schema = 'app'): [string, unknown[]] => [
  `select ${schema}.save_service(${list(SERVICE_KEYS.length)}) as item`,
  SERVICE_KEYS.map((key) => args[key]),
];
export const saveAddonSql = (args: AddonArgs, schema = 'app'): [string, unknown[]] => [
  `select ${schema}.save_addon(${list(ADDON_KEYS.length)}) as item`,
  ADDON_KEYS.map((key) => args[key]),
];

async function item<T>(db: Db, [text, values]: [string, unknown[]]): Promise<T> {
  return (await db.query(text, values)).rows[0].item as T;
}
export const saveService = (db: Db, args: ServiceArgs) =>
  item<CatalogueService>(db, saveServiceSql(args));
export const saveAddon = (db: Db, args: AddonArgs) => item<CatalogueAddon>(db, saveAddonSql(args));
export const setServiceActive = (db: Db, s: CatalogueService, on: boolean) =>
  item<CatalogueService>(db, [
    'select app.set_service_active($1, $2, $3) as item',
    [s.id, s.version, on],
  ]);
export const setAddonActive = (db: Db, a: CatalogueAddon, on: boolean) =>
  item<CatalogueAddon>(db, ['select app.set_addon_active($1, $2, $3) as item', [a.id, a.version, on]]);

/** An add-on that is on and can be included. */
export async function includable(db: Db, name: string, category: Category = 'massage') {
  return setAddonActive(db, await saveAddon(db, newAddon(name, { p_category: category })), true);
}

/** A call of a database function through the data API. A success here is really saved. */
export async function rpc<T = unknown>(name: string, token: string | undefined, args: object) {
  const answer = await dataApi(`rpc/${name}`, { method: 'POST', token, body: args });
  return answer as { status: number; body: T };
}

export async function saved<T>(name: string, token: string, args: object): Promise<T> {
  const answer = await rpc<T>(name, token, args);
  expect(answer.status, name).toBe(200);
  return answer.body;
}

const TABLES = ['services', 'addons', 'service_included_addons', 'catalogue_changes'] as const;

/** Every row of every catalogue table, as text. */
export async function fingerprint(db: Db, { withoutTestItems = false } = {}) {
  const testServices = `select id from app.services where slug ~ '${TEST_ITEM}'`;
  const testAddons = `select id from app.addons where code ~ '${TEST_ITEM}'`;
  const others: Record<(typeof TABLES)[number], string> = {
    services: `t.slug !~ '${TEST_ITEM}'`,
    addons: `t.code !~ '${TEST_ITEM}'`,
    service_included_addons: `t.service_id not in (${testServices})`,
    catalogue_changes: `coalesce(t.service_id not in (${testServices}), true)
      and coalesce(t.addon_id not in (${testAddons}), true)`,
  };
  const all: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const { rows } = await db.query(
      `select to_jsonb(t)::text as row from app.${table} t
       where ${withoutTestItems ? others[table] : 'true'} order by 1`,
    );
    all[table] = rows.map((r) => r.row);
  }
  return all;
}
