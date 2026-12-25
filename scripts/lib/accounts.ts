// Made-up accounts on casa-test: the seven shared ones, and the short-lived ones that a
// test or trial makes for itself. Design 0003, sections 10 and 11. Nothing here prints an
// email, password or key.
import { randomBytes } from 'node:crypto';
import { AuthClient, createClient } from '@supabase/supabase-js';
import { assertCasaTest, type Env } from './guard.ts';
import type { Queryable } from './queryable.ts';
import { Failed, reason } from './safe.ts';
import { promoteToSuperAdmin } from './super-admin.ts';
import type { Role } from '../../shared/api.ts';

/** An ending that can never receive mail. */
export const TEST_DOMAIN = 'casa-test.invalid';

/** An account made for a single run. Also valid as a Postgres pattern. */
export const RUN_EMAIL = /^t-[a-z0-9]+-[0-9]+@casa-test\.invalid$/;

/** The documented Turnstile dummy token, for Node tests with the test secret. */
export const DUMMY_CAPTCHA_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

export interface SharedAccount {
  key: string;
  name: string;
  role: Role;
  active: boolean;
  verified: boolean;
}

const shared = (key: string, name: string, role: Role, active = true, verified = true) => ({
  key,
  name,
  role,
  active,
  verified,
});

/** The owner is last: any other holder of the role has then been moved off it. */
export const SHARED_ACCOUNTS: readonly SharedAccount[] = [
  shared('admin', 'Test Admin', 'admin'),
  shared('reception', 'Test Reception', 'receptionist'),
  shared('therapist', 'Test Therapist', 'therapist'),
  shared('customer', 'Test Customer', 'customer'),
  shared('inactive', 'Test Inactive', 'customer', false),
  shared('unverified', 'Test Unverified', 'customer', true, false),
  shared('owner', 'Test Owner', 'super_admin'),
];

export const sharedEmail = (key: string) => `${key}@${TEST_DOMAIN}`;

/** 43 characters, under Supabase's 72 bytes. */
export const randomPassword = () => randomBytes(32).toString('base64url');

export function apiSettings(env: Env = process.env) {
  const { url } = assertCasaTest(env);
  const secretKey = env.SUPABASE_SECRET_KEY ?? '';
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY ?? '';
  if (!secretKey.startsWith('sb_secret_')) {
    throw new Failed('SUPABASE_SECRET_KEY must be set to the casa-test secret key.');
  }
  if (!publishableKey.startsWith('sb_publishable_')) {
    throw new Failed('SUPABASE_PUBLISHABLE_KEY must be set to the casa-test publishable key.');
  }
  return { url, secretKey, publishableKey };
}

// Both keep nothing: each client is its own "browser".
let clients = 0;
const keepsNothing = () => ({
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
  storageKey: `casa.script.${++clients}`,
});

/** Holds the secret key. Used only to make and remove accounts and links; sends nothing. */
export function adminClient(env: Env = process.env) {
  const { url, secretKey } = apiSettings(env);
  return createClient(url, secretKey, { auth: keepsNothing() });
}

/**
 * Built as the browser builds its own (src/auth/clients.ts): the public key in `apikey`
 * only. createClient would also send it in `Authorization`.
 */
export function publicClient(env: Env = process.env) {
  const { url, publishableKey } = apiSettings(env);
  return new AuthClient({
    ...keepsNothing(),
    url: `${url}/auth/v1`,
    headers: { apikey: publishableKey },
  });
}

export type AdminClient = ReturnType<typeof adminClient>;

async function hasTables(db: Queryable): Promise<boolean> {
  const { rows } = await db.query("select to_regclass('app.profiles') is not null as present");
  return rows[0]?.present === true;
}

/** One account by id, whatever its address. The caller has made sure it may go. */
export async function removeById(db: Queryable, admin: AdminClient, id: string, tables: boolean) {
  if (tables) {
    // Records, then profile, then sign-in (design 0003, section 2, problem 7).
    await db.query('delete from app.therapists where user_id = $1', [id]);
    await db.query('delete from app.customers where user_id = $1', [id]);
    await db.query('delete from app.profiles where id = $1', [id]);
  }
  const { error } = await admin.auth.admin.deleteUser(id);
  // A profile without a sign-in is a leftover too.
  if (error && error.code !== 'user_not_found') throw error;
}

/** The ids of sign-ins and profiles that match. `condition` is ours, never outside text. */
async function findIds(db: Queryable, tables: boolean, condition: string, value: string) {
  const from = ['auth.users', ...(tables ? ['app.profiles'] : [])];
  const { rows } = await db.query(
    from.map((table) => `select id from ${table} where ${condition}`).join(' union '),
    [value],
  );
  return rows.map((row) => String(row.id));
}

/** Removes one made-up account, whatever is left of it. */
export async function removeByEmail(db: Queryable, admin: AdminClient, email: string) {
  if (!email.toLowerCase().endsWith(`@${TEST_DOMAIN}`)) {
    throw new Failed(`Only accounts at ${TEST_DOMAIN} are removed.`);
  }
  const tables = await hasTables(db);
  for (const id of await findIds(db, tables, 'lower(email) = lower($1)', email)) {
    await removeById(db, admin, id, tables);
  }
}

/** Run accounts that an earlier, broken run left behind. */
export async function removeLeftovers(db: Queryable, admin: AdminClient): Promise<number> {
  const tables = await hasTables(db);
  const old = "email ~ $1 and created_at < now() - interval '1 hour'";
  const ids = await findIds(db, tables, old, RUN_EMAIL.source);
  for (const id of ids) await removeById(db, admin, id, tables);
  return ids.length;
}

/** Hands out this run's addresses, and removes every one of them at the end. */
export function createRun(db: Queryable, admin: AdminClient, id = randomBytes(5).toString('hex')) {
  const emails: string[] = [];
  return {
    email(): string {
      const email = `t-${id}-${emails.length + 1}@${TEST_DOMAIN}`;
      emails.push(email);
      return email;
    },
    async cleanUp() {
      const failures: string[] = [];
      for (const email of emails) {
        try {
          await removeByEmail(db, admin, email);
        } catch (error) {
          failures.push(reason(error));
        }
      }
      if (failures.length > 0) {
        const what = failures.length === 1 ? 'test account' : 'test accounts';
        throw new Failed(
          `${failures.length} ${what} could not be removed (${failures[0]}). The next run removes leftovers.`,
        );
      }
    },
  };
}

/**
 * Makes the shared sign-ins that are missing, without sending email, and sets their
 * password. Returns how many it made. Roles and records are set by applySharedStates.
 */
export async function ensureSharedSignIns(
  db: Queryable,
  admin: AdminClient,
  password: string,
): Promise<number> {
  if (!(await hasTables(db))) throw new Failed('Push migration 2 first: there are no tables yet.');
  let made = 0;
  for (const account of SHARED_ACCOUNTS) {
    const email = sharedEmail(account.key);
    const { rows } = await db.query(
      `select u.id, u.email_confirmed_at is not null as verified, p.id is not null as has_profile
       from auth.users u left join app.profiles p on p.id = u.id
       where lower(u.email) = $1`,
      [email],
    );
    let existing: Record<string, unknown> | undefined = rows[0];
    // Without a profile, or verified when it must not be, it is made again.
    if (existing && (!existing.has_profile || (!account.verified && existing.verified))) {
      await removeByEmail(db, admin, email);
      existing = undefined;
    }
    if (existing) {
      const { error } = await admin.auth.admin.updateUserById(String(existing.id), {
        password,
        ...(account.verified && !existing.verified ? { email_confirm: true } : {}),
      });
      if (error) throw error;
    } else {
      // A profile whose sign-in was deleted in the dashboard would block the sign-up.
      await removeByEmail(db, admin, email);
      const { error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: account.verified,
        user_metadata: { name: account.name },
      });
      if (error) throw error;
      made += 1;
    }
  }
  return made;
}

/** Sets role, active flag and records. No commit of its own. Writes only what differs. */
export async function applySharedStates(db: Queryable): Promise<void> {
  for (const account of SHARED_ACCOUNTS) await applyState(db, sharedEmail(account.key), account);
}

/** The same for one account, by its lower-case email. No commit of its own. */
export async function applyState(
  db: Queryable,
  email: string,
  account: Pick<SharedAccount, 'role' | 'active'>,
): Promise<void> {
  await db.query(
    'update app.profiles set is_active = $2 where lower(email) = $1 and is_active is distinct from $2',
    [email, account.active],
  );

  if (account.role === 'super_admin') {
    const { rows } = await db.query('select role from app.profiles where lower(email) = $1', [email]);
    if (rows[0]?.role !== 'super_admin' && (await promoteToSuperAdmin(db, email)) !== 1) {
      throw new Failed('The owner test account could not be made the super admin.');
    }
  } else {
    await db.query(
      'update app.profiles set role = $2 where lower(email) = $1 and role is distinct from $2',
      [email, account.role],
    );
  }

  const own = 'select id from app.profiles where lower(email) = $1';
  if (account.role === 'customer') {
    await db.query(
      `insert into app.customers (user_id) ${own}
       on conflict (user_id) do update set deleted_at = null
       where app.customers.deleted_at is not null`,
      [email],
    );
  } else {
    await db.query(`delete from app.customers where user_id in (${own})`, [email]);
  }
  if (account.role === 'therapist') {
    await db.query(
      `insert into app.therapists (user_id) ${own}
       on conflict (user_id) do update set deleted_at = null, is_bookable = true
       where app.therapists.deleted_at is not null or not app.therapists.is_bookable`,
      [email],
    );
  } else {
    await db.query(`delete from app.therapists where user_id in (${own})`, [email]);
  }
}
