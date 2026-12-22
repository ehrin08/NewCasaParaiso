// Shared set-up for the casa-test database tests (design 0003, section 11). Importing this
// touches nothing: the guard, the connection and the lock start in beforeAll.
// Tests assert on codes and booleans, never on sessions, so a failure prints no token.
import { afterAll, beforeAll, vi } from 'vitest';
import {
  adminClient,
  createRun,
  DUMMY_CAPTCHA_TOKEN,
  publicClient,
  randomPassword,
  removeLeftovers,
  SHARED_ACCOUNTS,
  sharedEmail,
  type AdminClient,
} from '../../scripts/lib/accounts.ts';
import { connect } from '../../scripts/lib/db.ts';
import { assertCasaTest } from '../../scripts/lib/guard.ts';
import { patiently } from '../../scripts/lib/rate-limit.ts';
import { freeRunLock, takeRunLock } from '../../scripts/lib/run-lock.ts';
import { Failed, reason } from '../../scripts/lib/safe.ts';
import { testAccountPassword } from '../../scripts/lib/test-password.ts';
import worker from '../../worker/index.ts';

// Real network calls, and now and then a wait for Supabase's limits.
vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Db = Awaited<ReturnType<typeof connect>>;

export interface Suite {
  db: Db;
  admin: AdminClient;
  run: ReturnType<typeof createRun>;
}

/** Guard, one connection, the run lock, this file's accounts, and their removal. */
export function useSuite(): Suite {
  const suite = {} as Suite;
  beforeAll(async () => {
    assertCasaTest();
    suite.admin = adminClient();
    suite.db = await connect();
    await takeRunLock(suite.db);
    await removeLeftovers(suite.db, suite.admin);
    suite.run = createRun(suite.db, suite.admin);
  });
  afterAll(async () => {
    if (!suite.db) return;
    try {
      await suite.run?.cleanUp();
    } finally {
      await freeRunLock(suite.db);
      await suite.db.end();
    }
  });
  return suite;
}

/** Fails with a short code, never Supabase's text. */
export function ok<T extends { error: unknown }>(result: T): T {
  if (result.error) throw new Failed(`Supabase refused: ${reason(result.error)}`);
  return result;
}

export interface Account {
  id: string;
  email: string;
  password: string;
}

/** A new account of this run, made with the admin API, so nothing is sent. */
export async function newAccount(
  suite: Suite,
  { verified = true, data = { name: 'Test Person' } as Record<string, unknown> } = {},
): Promise<Account> {
  const email = suite.run.email();
  const password = randomPassword();
  const { data: made } = ok(
    await suite.admin.auth.admin.createUser({
      email,
      password,
      email_confirm: verified,
      user_metadata: data,
    }),
  );
  return { id: made.user!.id, email, password };
}

/** A sign-in as the browser makes it. Reuse the result: sign-ins are limited. */
export async function signIn(email: string, password: string) {
  const client = publicClient();
  const { data, error } = await patiently(() =>
    client.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken: DUMMY_CAPTCHA_TOKEN },
    }),
  );
  return { client, code: error?.code, token: data.session?.access_token };
}

export async function session(email: string, password: string) {
  const { client, code, token } = await signIn(email, password);
  if (!token) throw new Failed(`The sign-in made no session: ${code ?? 'no code'}`);
  return { client, token };
}

/** A link check as the page makes it. These are limited too. */
export function verifyOtp(
  client: ReturnType<typeof publicClient>,
  params: Parameters<ReturnType<typeof publicClient>['auth']['verifyOtp']>[0],
) {
  return patiently(() => client.auth.verifyOtp(params));
}

/** The session a person has after opening a reset link and pressing Save. */
export async function resetSession(suite: Suite, email: string) {
  const { data } = ok(await suite.admin.auth.admin.generateLink({ type: 'recovery', email }));
  const client = publicClient();
  const { data: used } = ok(
    await verifyOtp(client, { token_hash: data.properties!.hashed_token, type: 'recovery' }),
  );
  if (!used.session) throw new Failed('The reset token made no session.');
  return { client, token: used.session.access_token };
}

export async function isVerified(db: Db, email: string): Promise<boolean> {
  const { rows } = await db.query(
    'select email_confirmed_at is not null as verified from auth.users where lower(email) = $1',
    [email],
  );
  if (rows.length !== 1) throw new Failed('The account was not found.');
  return rows[0].verified;
}

export async function profile(db: Db, id: string) {
  const { rows } = await db.query(
    'select name, email, phone, role, is_active from app.profiles where id = $1',
    [id],
  );
  return rows[0];
}

/** The seven shared accounts must be there and as the script leaves them. Reads only. */
export async function requireSharedAccounts(db: Db) {
  const { rows } = await db.query(
    'select email, role, is_active from app.profiles where email = any($1)',
    [SHARED_ACCOUNTS.map((account) => sharedEmail(account.key))],
  );
  const ready = SHARED_ACCOUNTS.every((account) =>
    rows.some(
      (row) =>
        row.email === sharedEmail(account.key) &&
        row.role === account.role &&
        row.is_active === account.active,
    ),
  );
  if (!ready) throw new Failed('Run "npm run accounts:test" first: the shared accounts are not ready.');
}

export async function sharedSession(key: string) {
  return session(sharedEmail(key), testAccountPassword());
}

export type DatabaseRole = 'anon' | 'authenticated' | 'service_role' | 'postgres';

/** Runs as a database role with a person's claims, in a transaction that is rolled back. */
export async function asRole<T>(
  db: Db,
  role: DatabaseRole,
  userId: string | null,
  work: () => Promise<T>,
): Promise<T> {
  await db.query('begin');
  try {
    if (userId) {
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, role }),
      ]);
    }
    if (role !== 'postgres') await db.query(`set local role ${role}`);
    return await work();
  } finally {
    await db.query('rollback');
  }
}

/** The database's refusal of one statement, or "allowed". */
export async function refusal(
  db: Db,
  role: DatabaseRole,
  userId: string | null,
  text: string,
  values: unknown[] = [],
): Promise<{ code?: string; detail?: string } | 'allowed'> {
  return asRole(db, role, userId, async () => {
    try {
      await db.query(text, values);
      return 'allowed' as const;
    } catch (error) {
      const { code, detail } = error as { code?: string; detail?: string };
      return { code, detail: code?.startsWith('PT') ? detail : undefined };
    }
  });
}

const settings = () => ({
  SUPABASE_URL: process.env.SUPABASE_URL!,
  SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY!,
});

/** Calls Supabase's data API directly, as anyone with the public key can. */
export async function dataApi(
  path: string,
  {
    method = 'GET',
    token,
    profile: schema = 'api',
    body,
  }: { method?: string; token?: string; profile?: string; body?: unknown } = {},
) {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = settings();
  const headers: Record<string, string> = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    'Content-Type': 'application/json',
    [method === 'GET' || method === 'HEAD' ? 'Accept-Profile' : 'Content-Profile']: schema,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

/** Calls our own API, in this process, against casa-test. */
export async function api(path: string, token?: string) {
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const response = await worker.request(path, { headers }, settings());
  return { status: response.status, body: await response.json() };
}
