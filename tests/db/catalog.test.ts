// What the migrations really made: rights, owners, search_path, row-level security.
import { describe, expect, test } from 'vitest';
import {
  API_ROLES,
  FUNCTIONS,
  readFunctions,
  TABLES,
} from '../../scripts/lib/expected-rights.ts';
import { useSuite } from './helpers.ts';

const suite = useSuite();

const DEFINER = [
  'app.add_hour_rule(uuid,text,date,date,time,time,text)',
  'app.check_part_closure(date,date,time,time)',
  'app.end_hour_rule(bigint)',
  'app.get_admin_catalogue()',
  'app.get_home(text)',
  'app.get_me()',
  'app.get_opening_days(date)',
  'app.get_opening_hours()',
  'app.handle_new_user()',
  'app.handle_user_email_change()',
  'app.remove_hour_rule(bigint)',
  'app.require_role(text[])',
  'app.save_addon(bigint,integer,text,text,text,bigint,integer)',
  'app.save_service(bigint,integer,text,text,text,bigint,boolean,integer,boolean,bigint[])',
  'app.save_usual_hours(integer,time,time,integer)',
  'app.set_addon_active(bigint,integer,boolean)',
  'app.set_service_active(bigint,integer,boolean)',
];

const ROLE_LIST = API_ROLES.map((role) => `'${role}'`).join(', ');

describe('functions', () => {
  test('exactly the planned functions, and exactly who may run each', async () => {
    const real = await readFunctions(suite.db);
    expect(Object.fromEntries(real.map((f) => [f.signature, f.mayRun]))).toEqual(FUNCTIONS);
  });

  test('all belong to postgres and have an empty search_path', async () => {
    for (const f of await readFunctions(suite.db)) {
      expect(f.owner, f.signature).toBe('postgres');
      expect(f.config, f.signature).toEqual(['search_path=""']);
    }
  });

  test('only the planned ones run with the owner rights', async () => {
    const real = await readFunctions(suite.db);
    expect(real.filter((f) => f.definer).map((f) => f.signature).sort()).toEqual(DEFINER);
  });

  test('no parameter has a default, so a forgotten one never means "none"', async () => {
    const { rows } = await suite.db.query(
      `select p.oid::regprocedure::text as signature
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('app', 'api') and p.pronargdefaults > 0`,
    );
    expect(rows).toEqual([]);
  });

  test.each(['app', 'api', 'public'])('a new function in %s starts closed', async (schema) => {
    await suite.db.query('begin');
    try {
      await suite.db.query(
        `create function ${schema}.casa_rights_probe() returns int language sql as 'select 1'`,
      );
      const { rows } = await suite.db.query(
        `select has_function_privilege('public', '${schema}.casa_rights_probe()', 'execute') as open`,
      );
      expect(rows[0].open).toBe(false);
    } finally {
      await suite.db.query('rollback');
    }
  });
});

describe('tables', () => {
  test('exactly the planned tables, all with row-level security', async () => {
    const { rows } = await suite.db.query(
      `select 'app.' || c.relname as name, c.relkind, c.relrowsecurity
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('r', 'p', 'v', 'm', 'f') order by 1`,
    );
    expect(rows.map((row) => row.name)).toEqual([...TABLES].sort());
    for (const row of rows) {
      expect(row.relkind, row.name).toBe('r');
      expect(row.relrowsecurity, row.name).toBe(true);
    }
  });

  test('there are no policies', async () => {
    const { rows } = await suite.db.query(
      "select policyname from pg_policies where schemaname in ('app', 'api')",
    );
    expect(rows).toEqual([]);
  });

  test('no request role has any right on a table, a column or a sequence', async () => {
    const { rows } = await suite.db.query(
      `select r.role, c.relname
       from unnest(array[${ROLE_LIST}]) as r(role)
       cross join pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and case
         when c.relkind = 'r' then
           has_table_privilege(r.role, c.oid, 'select, insert, update, delete, truncate, references, trigger')
           or has_any_column_privilege(r.role, c.oid, 'select, insert, update, references')
         when c.relkind = 'S' then has_sequence_privilege(r.role, c.oid, 'usage, select, update')
         else false end`,
    );
    expect(rows).toEqual([]);
  });

  test('request roles may use the two schemas and create nothing in them', async () => {
    const { rows } = await suite.db.query(
      `select r.role, s.name,
              has_schema_privilege(r.role, s.name, 'usage') as uses,
              has_schema_privilege(r.role, s.name, 'create') as creates
       from unnest(array[${ROLE_LIST}]) as r(role)
       cross join unnest(array['app', 'api']) as s(name)`,
    );
    expect(rows).toHaveLength(8);
    for (const row of rows) {
      expect(row.uses, `${row.role} ${row.name}`).toBe(row.role !== 'public');
      expect(row.creates, `${row.role} ${row.name}`).toBe(false);
    }
  });

  test('lengths, and what may be empty', async () => {
    const { rows } = await suite.db.query(
      `select column_name, is_nullable, character_maximum_length as length
       from information_schema.columns
       where table_schema = 'app' and table_name = 'profiles' order by ordinal_position`,
    );
    expect(rows.map((r) => [r.column_name, r.is_nullable, r.length])).toEqual([
      ['id', 'NO', null],
      ['name', 'NO', 255],
      ['email', 'NO', null],
      ['phone', 'YES', 30],
      ['role', 'NO', null],
      ['is_active', 'NO', null],
      ['created_at', 'NO', null],
      ['updated_at', 'NO', null],
    ]);
  });

  test('the catalogue triggers are on', async () => {
    const { rows } = await suite.db.query(
      `select c.relname || '.' || t.tgname as name
       from pg_trigger t join pg_class c on c.oid = t.tgrelid
       where c.relname in ('services', 'addons') and c.relnamespace = 'app'::regnamespace
         and not t.tgisinternal and t.tgenabled <> 'D'
       order by 1`,
    );
    expect(rows.map((row) => row.name)).toEqual([
      'addons.bump_version',
      'addons.record_change',
      'addons.touch_updated_at',
      'services.bump_version',
      'services.record_change',
      'services.touch_updated_at',
    ]);
  });

  test('the opening hours triggers are on', async () => {
    const { rows } = await suite.db.query(
      `select c.relname || '.' || t.tgname as name
       from pg_trigger t join pg_class c on c.oid = t.tgrelid
       where c.relname in ('settings', 'operating_hour_rules')
         and c.relnamespace = 'app'::regnamespace
         and not t.tgisinternal and t.tgenabled <> 'D'
       order by 1`,
    );
    expect(rows.map((row) => row.name)).toEqual([
      'operating_hour_rules.record_change',
      'settings.bump_version',
      'settings.record_change',
      'settings.touch_updated_at',
    ]);
  });

  test('the two triggers on sign-ins are on', async () => {
    const { rows } = await suite.db.query(
      `select tgname from pg_trigger
       where tgrelid = 'auth.users'::regclass and not tgisinternal and tgenabled <> 'D'
         and tgname like 'on_auth_user_%' order by 1`,
    );
    expect(rows.map((row) => row.tgname)).toEqual([
      'on_auth_user_created',
      'on_auth_user_email_changed',
    ]);
  });
});
