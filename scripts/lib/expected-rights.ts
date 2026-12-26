// Every function and table the migrations make, and who may run each function. The
// database tests compare the real catalog with this; a unit test compares the SQL files.
// A new function gets a row here before it gets a grant.
import type { Queryable } from './queryable.ts';

/** Signature to the roles that may run it. An empty list means only the owner. */
export const FUNCTIONS: Readonly<Record<string, readonly string[]>> = {
  'api.health()': ['anon'],
  'app.touch_updated_at()': [],
  'app.new_customer_code()': [],
  'app.handle_new_user()': [],
  'app.handle_user_email_change()': [],
  'app.require_role(text[])': [],
  'app.get_me()': ['authenticated'],
  'app.get_home(text)': ['authenticated'],
  'api.get_me()': ['authenticated'],
  'api.get_home(text)': ['authenticated'],
  // Catalogue: design 0004, section 3. The helpers are granted to nobody.
  'app.bump_version()': [],
  'app.lock_catalogue()': [],
  'app.new_identifier(text,text,text[])': [],
  'app.service_json(bigint)': [],
  'app.addon_json(bigint)': [],
  'app.record_catalogue_change()': [],
  'app.get_admin_catalogue()': ['authenticated'],
  'app.save_service(bigint,integer,text,text,text,bigint,boolean,integer,boolean,bigint[])': [
    'authenticated',
  ],
  'app.save_addon(bigint,integer,text,text,text,bigint,integer)': ['authenticated'],
  'app.set_service_active(bigint,integer,boolean)': ['authenticated'],
  'app.set_addon_active(bigint,integer,boolean)': ['authenticated'],
  'api.get_admin_catalogue()': ['authenticated'],
  'api.save_service(bigint,integer,text,text,text,bigint,boolean,integer,boolean,bigint[])': [
    'authenticated',
  ],
  'api.save_addon(bigint,integer,text,text,text,bigint,integer)': ['authenticated'],
  'api.set_service_active(bigint,integer,boolean)': ['authenticated'],
  'api.set_addon_active(bigint,integer,boolean)': ['authenticated'],
  // Opening hours: design 0005, section 4. The helpers are granted to nobody.
  'app.record_hours_change()': [],
  'app.manila_today()': [],
  'app.manila_range(date,time,time)': [],
  'app.open_days(date,date)': [],
  'app.lock_hours()': [],
  'app.opening_hours_json()': [],
  'app.require_own_repeat(bigint,text)': [],
  'app.get_opening_hours()': ['authenticated'],
  'app.get_opening_days(date)': ['authenticated'],
  'app.check_part_closure(date,date,time,time)': ['authenticated'],
  'app.save_usual_hours(integer,time,time,integer)': ['authenticated'],
  'app.add_hour_rule(uuid,text,date,date,time,time,text)': ['authenticated'],
  'app.end_hour_rule(bigint)': ['authenticated'],
  'app.remove_hour_rule(bigint)': ['authenticated'],
  'api.get_opening_hours()': ['authenticated'],
  'api.get_opening_days(date)': ['authenticated'],
  'api.check_part_closure(date,date,time,time)': ['authenticated'],
  'api.save_usual_hours(integer,time,time,integer)': ['authenticated'],
  'api.add_hour_rule(uuid,text,date,date,time,time,text)': ['authenticated'],
  'api.end_hour_rule(bigint)': ['authenticated'],
  'api.remove_hour_rule(bigint)': ['authenticated'],
};

/** The functions each migration adds, for a database that is only partly pushed. */
export const MIGRATION_FUNCTIONS: Readonly<Record<1 | 2 | 3, readonly string[]>> = {
  1: ['api.health()', 'app.touch_updated_at()'],
  2: ['app.new_customer_code()', 'app.handle_new_user()', 'app.handle_user_email_change()'],
  3: [
    'app.require_role(text[])',
    'app.get_me()',
    'app.get_home(text)',
    'api.get_me()',
    'api.get_home(text)',
  ],
};

export const TABLES: readonly string[] = [
  'app.profiles',
  'app.customers',
  'app.therapists',
  'app.services',
  'app.addons',
  'app.service_included_addons',
  'app.catalogue_changes',
  'app.settings',
  'app.operating_hour_rules',
  'app.hours_history',
];

/** The database roles a request can arrive as, and `public`, which means everyone. */
export const API_ROLES = ['public', 'anon', 'authenticated', 'service_role'] as const;

export interface FunctionFacts {
  signature: string;
  owner: string;
  definer: boolean;
  config: string[];
  mayRun: string[];
}

/** What the catalog really says about every function in `app` and `api`. */
export async function readFunctions(db: Queryable): Promise<FunctionFacts[]> {
  const may = API_ROLES.map(
    (role) => `case when has_function_privilege('${role}', p.oid, 'execute') then '${role}' end`,
  ).join(', ');
  const { rows } = await db.query(
    `select p.oid::regprocedure::text as signature,
            pg_get_userbyid(p.proowner) as owner,
            p.prosecdef as definer,
            coalesce(p.proconfig, '{}') as config,
            array_remove(array[${may}]::text[], null) as may_run
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('app', 'api')
     order by 1`,
  );
  return rows.map((row) => ({
    // PostgreSQL prints the type `time` in full. Short, as the SQL files write it.
    signature: (row.signature as string).replaceAll('time without time zone', 'time'),
    owner: row.owner as string,
    definer: row.definer as boolean,
    config: row.config as string[],
    mayRun: row.may_run as string[],
  }));
}
