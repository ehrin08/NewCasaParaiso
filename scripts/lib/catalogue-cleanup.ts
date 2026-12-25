// Removes the catalogue items that database tests really saved (design 0004, section 11).
// The app cannot delete. These tests connect as the owner of the tables, which can.
import type { Queryable } from './queryable.ts';
import { Failed } from './safe.ts';
import { inTransaction } from './suite-connections.ts';

/** The identifier or code of any item a test made: `t-<run>-<n>-...`. A Postgres pattern too. */
export const TEST_ITEM = '^t-[0-9a-f]{10}-[0-9]+(-|$)';

/**
 * Which items: this run's own, made since it started, or (without `run`) everything made
 * by tests before it started. The run lock proves that no other test is using those.
 */
export interface Which {
  startedAt: Date;
  run?: string;
}

export async function removeTestItems(db: Queryable, { startedAt, run }: Which): Promise<number> {
  if (run !== undefined && !/^[0-9a-f]{10}$/.test(run)) throw new Failed('That is not a run id.');
  // A begin inside a transaction only warns, and the commit below would then commit
  // whatever else was open, such as a test's deletes that must be rolled back.
  if (await inTransaction(db)) {
    throw new Failed('A transaction is already open on this connection. Nothing was removed.');
  }
  const has = async (table: string) =>
    (await db.query('select to_regclass($1) is not null as present', [table])).rows[0]?.present ===
    true;
  // Before the migrations are pushed there is nothing to remove.
  if (!(await has('app.services'))) return 0;
  const history = await has('app.catalogue_changes');

  const pattern = run === undefined ? TEST_ITEM : `^t-${run}-[0-9]+(-|$)`;
  const when = run === undefined ? 'created_at < $2' : 'created_at >= $2';

  await db.query('begin');
  try {
    await db.query('select app.lock_catalogue()');
    const ids = async (table: string, column: string) =>
      (
        await db.query(`select id from ${table} where ${column} ~ $1 and ${when}`, [
          pattern,
          startedAt,
        ])
      ).rows.map((row) => String(row.id));
    const services = await ids('app.services', 'slug');
    const addons = await ids('app.addons', 'code');
    const both = [services, addons];

    const { rows } = await db.query(
      `select 1 from app.service_included_addons
       where (service_id = any($1::bigint[])) <> (addon_id = any($2::bigint[]))`,
      both,
    );
    if (rows.length > 0) {
      throw new Failed(
        'A package link joins a test item to a real one. Nothing was removed: a person must look.',
      );
    }
    // By id, in this order. Never truncate, never cascade.
    if (history) {
      await db.query(
        `delete from app.catalogue_changes
         where service_id = any($1::bigint[]) or addon_id = any($2::bigint[])`,
        both,
      );
    }
    await db.query('delete from app.service_included_addons where service_id = any($1::bigint[])', [
      services,
    ]);
    await db.query('delete from app.services where id = any($1::bigint[])', [services]);
    await db.query('delete from app.addons where id = any($1::bigint[])', [addons]);
    await db.query('commit');
    return services.length + addons.length;
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
}
