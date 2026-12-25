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

export const TABLES: readonly string[] = ['app.profiles', 'app.customers', 'app.therapists'];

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
    signature: row.signature as string,
    owner: row.owner as string,
    definer: row.definer as boolean,
    config: row.config as string[],
    mayRun: row.may_run as string[],
  }));
}
