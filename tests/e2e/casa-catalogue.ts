// The catalogue on casa-test, seen from Node by the browser tests. casa-test holds the spa's
// real menu, so a test may only read it. What a test saves is a made-up item, named so that
// the clean-up helper finds it, and every other row is compared before and after the run.
import { randomBytes } from 'node:crypto';
import { sharedEmail } from '../../scripts/lib/accounts.ts';
import { removeTestItems, TEST_ITEM, type Which } from '../../scripts/lib/catalogue-cleanup.ts';
import { Failed } from '../../scripts/lib/safe.ts';
import type { CatalogueAddon, CatalogueService } from '../../shared/api.ts';
import { type Db, openDb, reach } from './casa-test.ts';

/** A connection of its own for one piece of work, ended afterwards. */
async function withDb<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const db = await openDb();
  try {
    return await work(db);
  } finally {
    await db.end().catch(() => {});
  }
}

/** One read. Safe to repeat. */
export const read = <Row>(what: string, text: string, values: unknown[] = []) =>
  reach(what, () => withDb(async (db) => (await db.query(text, values)).rows as Row[]));

export async function databaseTime(db: Db): Promise<Date> {
  const { rows } = await reach('reading the database time', () =>
    db.query('select clock_timestamp() as now'),
  );
  return rows[0].now as Date;
}

/**
 * Removes made-up items with the shared helper. It opens its own transaction and commits
 * it, so `db` must be a connection that no test writes on.
 */
export const removeItems = (db: Db, which: Which) =>
  reach('removing made-up items', () => removeTestItems(db, which));

/** The same on a new connection. */
export const removeRunItems = (which: Which) => withDb((db) => removeItems(db, which));

const testServices = `select id from app.services where slug ~ '${TEST_ITEM}'`;
const testAddons = `select id from app.addons where code ~ '${TEST_ITEM}'`;
// Everything that is not wholly a test's: a link from a real item to a made-up one counts.
const REAL_ROWS = {
  services: `t.slug !~ '${TEST_ITEM}'`,
  addons: `t.code !~ '${TEST_ITEM}'`,
  service_included_addons: `t.service_id not in (${testServices})
    or t.addon_id not in (${testAddons})`,
  catalogue_changes: `coalesce(t.service_id not in (${testServices}), true)
    and coalesce(t.addon_id not in (${testAddons}), true)`,
};

export type Fingerprint = Record<keyof typeof REAL_ROWS, string[]>;

/** Every column of every row that is not a made-up item's, price history included. */
export async function realMenu(db: Db): Promise<Fingerprint> {
  const rows = {} as Fingerprint;
  for (const [table, where] of Object.entries(REAL_ROWS) as [keyof Fingerprint, string][]) {
    const answer = await reach('reading the real menu', () =>
      db.query(`select to_jsonb(t)::text as row from app.${table} t where ${where} order by 1`),
    );
    rows[table] = answer.rows.map((row) => String(row.row));
  }
  return rows;
}

export function assertSameMenu(before: Fingerprint, after: Fingerprint) {
  const changed = (Object.keys(REAL_ROWS) as (keyof Fingerprint)[]).filter(
    (table) => JSON.stringify(before[table]) !== JSON.stringify(after[table]),
  );
  if (changed.length > 0) {
    throw new Failed(
      `THE REAL MENU ON casa-test CHANGED DURING THE TESTS (${changed.join(', ')}). ` +
        'A person must compare it, and ask whether someone edited it during the run.',
    );
  }
}

/** Names that the clean-up recognises: `t-<10 hex>-<n> <label>`. */
export function madeUpNames() {
  const run = randomBytes(5).toString('hex');
  let count = 0;
  return { run, next: (label: string) => `t-${run}-${++count} ${label}` };
}

export async function profileId(account: string): Promise<string> {
  const rows = await read<{ id: string }>(
    'reading a shared account',
    'select id from app.profiles where email = $1',
    [sharedEmail(account)],
  );
  if (rows.length !== 1) throw new Failed('A shared account was not found.');
  return rows[0]!.id;
}

/**
 * Calls a database function as a shared account, in a transaction of its own, and commits.
 * Not repeated: a dropped answer may still have saved.
 */
async function savedAs<T>(account: string, text: string, values: unknown[]): Promise<T> {
  const id = await profileId(account);
  return reach(
    'saving through the database functions',
    () =>
      withDb(async (db) => {
        await db.query('begin');
        try {
          await db.query("select set_config('request.jwt.claims', $1, true)", [
            JSON.stringify({ sub: id, role: 'authenticated' }),
          ]);
          const { rows } = await db.query(text, values);
          await db.query('commit');
          return rows[0].item as T;
        } catch (error) {
          await db.query('rollback').catch(() => {});
          throw error;
        }
      }),
    1,
  );
}

/** Refuses any item that a test did not make. */
function onlyMadeUp(identifier: string) {
  if (!new RegExp(TEST_ITEM).test(identifier)) {
    throw new Failed('A test tried to change an item that it did not make.');
  }
}

/** A new massage add-on, or with `item` a change of it. Extra minutes 0. */
export function saveAddon(
  account: string,
  name: string,
  priceCentavos: number,
  item?: CatalogueAddon,
) {
  if (item) onlyMadeUp(item.code);
  onlyMadeUp(name.split(' ')[0]!);
  return savedAs<CatalogueAddon>(
    account,
    'select app.save_addon($1, $2, $3, $4, $5, $6, $7) as item',
    [item?.id ?? null, item?.version ?? null, 'massage', name, null, priceCentavos, 0],
  );
}

/** A new massage service with no add-ons, switched off. */
export function addService(account: string, name: string) {
  onlyMadeUp(name.split(' ')[0]!);
  return savedAs<CatalogueService>(
    account,
    'select app.save_service($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) as item',
    [null, null, 'massage', name, null, 50000, false, 60, false, []],
  );
}
