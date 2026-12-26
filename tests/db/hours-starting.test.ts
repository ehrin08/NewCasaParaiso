// The starting hours (design 0005, section 6; AC-1). The real row is only read, except in a
// transaction that cannot be committed and is rolled back. First, the proof that it cannot.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, expect, test } from 'vitest';
import { attempt, asAdmin, sharedId } from './catalogue.ts';
import { realHours } from '../../scripts/lib/hours-cleanup.ts';
import { blankSlate, neverCommit, storedUsual } from './hours.ts';
import { useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
beforeAll(async () => {
  admin = await sharedId(suite.db, 'admin');
});

const folder = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const tablesFile = readdirSync(folder).find((file) => file.endsWith('opening_hours_tables.sql'))!;
const loadStatement = readFileSync(folder + tablesFile, 'utf8').match(
  /insert into app\.settings \([\s\S]*?on conflict \(id\) do nothing;/,
)![0];

/** A commit of what `prepare` did, which must be refused. */
async function commitAfter(prepare: () => Promise<unknown>) {
  await suite.db.query('begin');
  try {
    await prepare();
    await expect(suite.db.query('commit')).rejects.toMatchObject({ code: '23505' });
  } finally {
    // After a refused commit there is nothing left to roll back, and this only warns.
    await suite.db.query('rollback');
  }
}

test('a transaction with the guard cannot be committed, and the real hours stay', async () => {
  const before = await realHours(suite.db);
  // First with a probe that touches no real row, so that a broken guard can harm nothing.
  // The test stops here if it is broken.
  await commitAfter(() =>
    neverCommit(suite.db, 'create temp table casa_guard_probe (id integer)'),
  );
  const { rows } = await suite.db.query(
    "select to_regclass('pg_temp.casa_guard_probe') is null as gone",
  );
  expect(rows[0].gone).toBe(true);

  await commitAfter(() => blankSlate(suite.db));
  expect(await realHours(suite.db)).toEqual(before);
});

const baseline = async () =>
  (
    await suite.db.query(
      `select action, changed_by, changed_at, details from app.hours_history
       where rule_id is null order by id limit 1`,
    )
  ).rows[0];

test('1:00 PM to 11:00 PM and 15 minutes were loaded, and recorded without a person', async () => {
  expect(await baseline()).toMatchObject({
    action: 'insert',
    changed_by: null,
    details: {
      id: 1,
      opens_at: '13:00:00',
      closes_at: '23:00:00',
      turnaround_minutes: 15,
      version: 1,
    },
  });
});

test('no dated change was loaded with them', async () => {
  const { rows } = await suite.db.query(
    'select 1 from app.hours_history where rule_id is not null and changed_at = $1',
    [(await baseline()).changed_at],
  );
  expect(rows).toEqual([]);
});

test('loading again never overwrites an edited value, and records nothing', async () => {
  await asAdmin(suite.db, admin, async () => {
    await neverCommit(
      suite.db,
      'select app.lock_hours()',
      `update app.settings set opens_at = '15:00', closes_at = '20:00', turnaround_minutes = 30
         where exists (select 1 from pg_temp.casa_never_commit)`,
    );
    const edited = await storedUsual(suite.db);
    const count = async () =>
      (await suite.db.query('select count(*)::int as n from app.hours_history')).rows[0].n;
    const before = await count();
    await suite.db.query(loadStatement);
    expect(await storedUsual(suite.db)).toEqual(edited);
    expect(await count()).toBe(before);
  });
});

test('there is one settings row, for good', async () => {
  await asAdmin(suite.db, admin, async () => {
    const insert = `insert into app.settings (id, opens_at, closes_at, turnaround_minutes)
      values ($1, '13:00', '23:00', 15)`;
    expect(await attempt(suite.db, insert, [2])).toEqual({ code: '23514' });
    expect(await attempt(suite.db, insert, [1])).toEqual({ code: '23505' });
  });
});
