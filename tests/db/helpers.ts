// Shared set-up for the casa-test database tests (design 0003, section 11). Importing this
// touches nothing: the guard, the connection and the lock start in beforeAll.
// Tests assert on codes and booleans, never on sessions, so a failure prints no token.
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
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
import { removeTestItems } from '../../scripts/lib/catalogue-cleanup.ts';
import { connect } from '../../scripts/lib/db.ts';
import { assertCasaTest } from '../../scripts/lib/guard.ts';
import {
  assertSameHours,
  realHours,
  removeTestHours,
  type RealHours,
} from '../../scripts/lib/hours-cleanup.ts';
import { patiently } from '../../scripts/lib/rate-limit.ts';
import { freeRunLock, takeRunLock } from '../../scripts/lib/run-lock.ts';
import { Failed, reason } from '../../scripts/lib/safe.ts';
import { closeOnce, closeSuite, dropIfAbandoned } from '../../scripts/lib/suite-connections.ts';
import { testAccountPassword } from '../../scripts/lib/test-password.ts';
import worker from '../../worker/index.ts';

// Real network calls, and now and then a wait for Supabase's limits.
vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

type Db = Awaited<ReturnType<typeof connect>>;

export interface Suite {
  /** For the tests only. Clean-up never runs on it. */
  db: Db;
  admin: AdminClient;
  run: ReturnType<typeof createRun>;
  /**
   * A name for a catalogue item, or a reason for a dated change, that is really saved.
   * Clean-up finds it by this start.
   */
  itemName(label: string): string;
}

/**
 * Guard, the run lock, this file's accounts, items and dated changes, their removal, and a
 * check that the spa's real hours are as they were. Two connections:
 * a private one for the lock and the clean-up, and suite.db for the tests
 * (scripts/lib/suite-connections.ts).
 */
export function useSuite(): Suite {
  const suite = {} as Suite;
  const id = randomBytes(5).toString('hex');
  let startedAt: Date | undefined;
  let items = 0;
  let keeper: Db | undefined;
  let hours: RealHours | undefined;
  let closeTest: (() => Promise<void>) | undefined;
  suite.itemName = (label) => `t-${id}-${++items} ${label}`;
  beforeAll(async () => {
    assertCasaTest();
    suite.admin = adminClient();
    keeper = await connect();
    await takeRunLock(keeper);
    startedAt = (await keeper.query('select clock_timestamp() as now')).rows[0].now as Date;
    // Items and changes before accounts: history rows point at the profile that made them.
    await removeTestItems(keeper, { startedAt });
    await removeTestHours(keeper, { startedAt });
    hours = await realHours(keeper);
    await removeLeftovers(keeper, suite.admin);
    suite.run = createRun(keeper, suite.admin, id);
    suite.db = await connect();
    closeTest = closeOnce(suite.db);
  });
  afterEach(async ({ signal }) => {
    if (closeTest) await dropIfAbandoned(suite.db, closeTest, signal.aborted);
  });
  afterAll(async () => {
    const own = keeper;
    if (!own) return;
    await closeSuite({
      closeTest: closeTest ?? (async () => {}),
      cleanUps: [
        async () => startedAt && removeTestHours(own, { startedAt, run: id }),
        async () => hours && assertSameHours(hours, await realHours(own)),
        async () => startedAt && removeTestItems(own, { startedAt, run: id }),
        async () => suite.run?.cleanUp(),
      ],
      keeper: async () => {
        try {
          await freeRunLock(own);
        } finally {
          await own.end();
        }
      },
    });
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
    client.signInWithPassword({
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
  params: Parameters<ReturnType<typeof publicClient>['verifyOtp']>[0],
) {
  return patiently(() => client.verifyOtp(params));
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
export async function api(
  path: string,
  token?: string,
  { method = 'GET', body }: { method?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await worker.request(
    path,
    { method, headers, body: body === undefined ? undefined : JSON.stringify(body) },
    settings(),
  );
  return { status: response.status, body: await response.json() };
}
