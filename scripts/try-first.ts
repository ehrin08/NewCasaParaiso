// The "Try first" trials of design 0003, section 14: items 2, 3 (dummy token), 4, 5 and
// 6(a), (b), (d). Prints pass or fail for each, with no email, password, token or key, and
// removes its own accounts. Stop and report if one fails.
import {
  adminClient,
  createRun,
  DUMMY_CAPTCHA_TOKEN,
  publicClient,
  randomPassword,
  removeLeftovers,
  type AdminClient,
} from './lib/accounts.ts';
import { connect, connectionConfig } from './lib/db.ts';
import { FUNCTIONS, MIGRATION_FUNCTIONS, readFunctions } from './lib/expected-rights.ts';
import { assertCasaTest } from './lib/guard.ts';
import type { Queryable } from './lib/queryable.ts';
import { patiently } from './lib/rate-limit.ts';
import { freeRunLock, takeRunLock } from './lib/run-lock.ts';
import { Failed, reason } from './lib/safe.ts';

export interface Trial {
  id: string;
  name: string;
  /** The migration it needs; 0 for trials of Supabase Auth alone. */
  needs: 0 | 1 | 2 | 3;
  run(): Promise<void>;
}

const NOT_RUN = 'NOT RUN  6(c)  reset check on a real sign-up: needs real email, so a person does it';

export async function runTrials(
  trials: Trial[],
  migrations: number,
  cleanUp: () => Promise<void>,
  print: (line: string) => void,
): Promise<number> {
  let failed = 0;
  let skipped = 0;
  try {
    for (const trial of trials) {
      const label = `${trial.id}  ${trial.name}`;
      if (trial.needs > migrations) {
        skipped += 1;
        print(`NOT RUN  ${label}: needs migration ${trial.needs}`);
        continue;
      }
      try {
        await trial.run();
        print(`PASS     ${label}`);
      } catch (error) {
        failed += 1;
        print(`FAIL     ${label}: ${reason(error)}`);
      }
    }
    print(NOT_RUN);
  } finally {
    try {
      await cleanUp();
      print('Trial accounts removed.');
    } catch (error) {
      failed += 1;
      print(`Clean-up failed: ${reason(error)}`);
    }
  }
  if (skipped > 0) print(`${skipped} trial(s) wait for later migrations.`);
  print(failed === 0 ? 'No trial failed.' : `${failed} failure(s). Stop and report them.`);
  return failed === 0 ? 0 : 1;
}

function check(condition: unknown, what: string): asserts condition {
  if (!condition) throw new Failed(what);
}

/** Throws what Supabase said as a short code, never its text. */
function ok<T extends { error: unknown }>(result: T): T {
  if (result.error) throw result.error;
  return result;
}

const code = (result: { error: { code?: string } | null }) => result.error?.code;

async function isVerified(db: Queryable, email: string): Promise<boolean> {
  const { rows } = await db.query(
    'select email_confirmed_at is not null as verified from auth.users where lower(email) = $1',
    [email],
  );
  check(rows.length === 1, 'the trial account was not found');
  return rows[0].verified === true;
}

interface Context {
  db: Queryable;
  admin: AdminClient;
  email(): string;
}

function signIn(email: string, password: string, captchaToken?: string) {
  const client = publicClient();
  return patiently(() =>
    client.signInWithPassword({
      email,
      password,
      options: captchaToken ? { captchaToken } : {},
    }),
  ).then((result) => ({ ...result, client }));
}

const signInWithDummy = (email: string, password: string) =>
  signIn(email, password, DUMMY_CAPTCHA_TOKEN);

async function newAccount({ admin, email }: Context, verified: boolean) {
  const account = { email: email(), password: randomPassword() };
  ok(await admin.auth.admin.createUser({ ...account, email_confirm: verified }));
  return account;
}

/** A sign-up made the way the public one is, without its email. */
async function signUpLink({ admin, email }: Context) {
  const account = { email: email(), password: randomPassword() };
  const { data } = ok(await admin.auth.admin.generateLink({ type: 'signup', ...account }));
  const token = data.properties?.email_otp;
  check(token, 'generateLink gave no email_otp');
  check(data.properties?.hashed_token, 'generateLink gave no hashed_token');
  return { ...account, token };
}

/** The session a person has after opening a reset link and pressing Save. */
async function resetSession({ admin }: Context, email: string) {
  const { data } = ok(await admin.auth.admin.generateLink({ type: 'recovery', email }));
  const client = publicClient();
  const { data: used } = ok(
    await patiently(() =>
      client.verifyOtp({ token_hash: data.properties!.hashed_token, type: 'recovery' }),
    ),
  );
  check(used.session, 'the reset token made no session');
  return client;
}

/** Runs inside a transaction that is always rolled back. */
async function rolledBack(db: Queryable, work: () => Promise<void>) {
  await db.query('begin');
  try {
    await work();
  } finally {
    await db.query('rollback');
  }
}

async function rightsAsPlanned(db: Queryable, migration: 1 | 2 | 3) {
  const real = new Map((await readFunctions(db)).map((f) => [f.signature, f]));
  for (const signature of MIGRATION_FUNCTIONS[migration]) {
    const facts = real.get(signature);
    check(facts, `${signature} is missing`);
    check(facts.owner === 'postgres', `${signature} is not owned by postgres`);
    check(
      facts.mayRun.join() === [...FUNCTIONS[signature]].join(),
      `${signature} may be run by [${facts.mayRun.join(', ')}]`,
    );
  }
}

export function buildTrials(context: Context): Trial[] {
  const { db } = context;
  let reset: { email: string; first: string; client: ReturnType<typeof publicClient> } | undefined;

  return [
    {
      id: '2a',
      name: 'postgres can put a trigger on auth.users and read it in a function (rolled back)',
      needs: 1,
      run: () =>
        rolledBack(db, async () => {
          await db.query(
            `create function app.try_first_reader(p_id uuid) returns boolean
             language sql stable security definer set search_path = '' as
             'select exists (select 1 from auth.users u
                             where u.id = p_id and u.email_confirmed_at is not null)'`,
          );
          await db.query(
            `create function app.try_first_trigger() returns trigger
             language plpgsql security definer set search_path = '' as
             'begin return new; end'`,
          );
          await db.query(
            `create trigger try_first_probe after insert on auth.users
             for each row execute function app.try_first_trigger()`,
          );
          await db.query('select app.try_first_reader(gen_random_uuid())');
          const { rows } = await db.query(
            `select has_function_privilege('public', 'app.try_first_reader(uuid)', 'execute') as open`,
          );
          check(rows[0].open === false, 'a new function is open to everyone');
          await rightsAsPlanned(db, 1);
        }),
    },
    {
      id: '2b',
      name: 'sign-ups make a customer profile, and migration 2 function rights are as planned',
      needs: 2,
      run: async () => {
        const { email } = await newAccount(context, true);
        const { rows } = await db.query(
          `select p.role, count(c.id)::int as customers
           from app.profiles p left join app.customers c on c.user_id = p.id
           where p.email = $1 group by p.role`,
          [email],
        );
        check(rows[0]?.role === 'customer', 'the trigger made no customer profile');
        check(rows[0]?.customers === 1, 'the trigger made no customer record');
        await rightsAsPlanned(db, 2);
      },
    },
    {
      id: '2c',
      name: 'the role check reads email_confirmed_at, and migration 3 rights are as planned',
      needs: 3,
      run: async () => {
        await rightsAsPlanned(db, 3);
        for (const verified of [true, false]) {
          const { email } = await newAccount(context, verified);
          await rolledBack(db, async () => {
            await db.query(
              `select set_config('request.jwt.claims',
                 json_build_object('sub', id)::text, true)
               from app.profiles where email = $1`,
              [email],
            );
            const call = db.query("select app.require_role('customer')");
            if (verified) return void (await call);
            const refused = await call.then(
              () => undefined,
              (error: { detail?: string }) => error.detail,
            );
            check(refused === 'email_unverified', 'an unverified account was not refused');
          });
        }
      },
    },
    {
      id: '3',
      name: 'CAPTCHA is on, and the apikey-only sign-in accepts the dummy token',
      needs: 0,
      run: async () => {
        const { email, password } = await newAccount(context, true);
        const without = await signIn(email, password);
        check(without.error, 'a sign-in without a token was not refused: CAPTCHA looks off');
        // Any other refusal, such as of the apikey header alone, is shown as itself.
        if (code(without) !== 'captcha_failed') throw without.error;
        ok(await signInWithDummy(email, password));
      },
    },
    {
      id: '4',
      name: "test links work, and B's email with A's token is refused",
      needs: 0,
      run: async () => {
        const a = await signUpLink(context);
        const b = await signUpLink(context);
        const use = (email: string) =>
          patiently(() => publicClient().verifyOtp({ email, token: a.token, type: 'email' }));

        const crossed = await use(b.email);
        check(crossed.error && !crossed.data.session, "B's email with A's token made a session");
        check(!(await isVerified(db, a.email)), 'A became verified');
        check(!(await isVerified(db, b.email)), 'B became verified');

        const own = ok(await use(a.email));
        check(own.data.session?.user.email === a.email, "A's token did not sign A in");
        check(!(await isVerified(db, b.email)), 'B became verified');
      },
    },
    {
      id: '5',
      name: 'unverified: right password says not confirmed, wrong says invalid',
      needs: 0,
      run: async () => {
        const account = await signUpLink(context);
        const right = await signInWithDummy(account.email, account.password);
        check(code(right) === 'email_not_confirmed', 'the right password gave another answer');
        const wrong = await signInWithDummy(account.email, randomPassword());
        check(code(wrong) === 'invalid_credentials', 'a wrong password gave another answer');
      },
    },
    {
      id: '6(a)',
      name: 'a reset token verifies, and the first password already fails',
      needs: 0,
      run: async () => {
        const { email, password } = await newAccount(context, false);
        const client = await resetSession(context, email);
        check(await isVerified(db, email), 'the account is not verified');
        const first = await signInWithDummy(email, password);
        check(code(first) === 'invalid_credentials', 'the first password was not refused');
        reset = { email, first: password, client };
      },
    },
    {
      id: '6(b)',
      name: 'after the new password is saved, it works and the first one fails',
      needs: 0,
      run: async () => {
        check(reset, '6(a) did not pass, so this was not tried');
        const password = randomPassword();
        ok(await reset.client.updateUser({ password }));
        ok(await signInWithDummy(reset.email, password));
        const first = await signInWithDummy(reset.email, reset.first);
        check(code(first) === 'invalid_credentials', 'the first password still works');
      },
    },
    {
      id: '6(d)',
      name: 'after a reset, the other session cannot refresh',
      needs: 0,
      run: async () => {
        const { email, password } = await newAccount(context, true);
        const other = ok(await signInWithDummy(email, password)).client;
        const resetting = await resetSession(context, email);
        ok(await resetting.updateUser({ password: randomPassword() }));
        const refreshed = await other.refreshSession();
        check(refreshed.error && !refreshed.data.session, 'the other session still refreshes');
      },
    },
  ];
}

export async function migrationsApplied(db: Queryable): Promise<number> {
  const { rows } = await db.query(
    `select to_regnamespace('app') is not null as one,
            to_regclass('app.profiles') is not null as two,
            to_regprocedure('app.require_role(text[])') is not null as three`,
  );
  const { one, two, three } = rows[0];
  return three ? 3 : two ? 2 : one ? 1 : 0;
}

async function main(print: (line: string) => void): Promise<number> {
  assertCasaTest();
  const admin = adminClient();
  connectionConfig();

  const db = await connect();
  try {
    await takeRunLock(db);
    await removeLeftovers(db, admin);
    const migrations = await migrationsApplied(db);
    print(`Migrations found on casa-test: ${migrations} of 3.`);
    print('Trials 3 to 6 test Supabase Auth alone and need no migration.');
    const run = createRun(db, admin);
    const code = await runTrials(
      buildTrials({ db, admin, email: run.email }),
      migrations,
      run.cleanUp,
      print,
    );
    await freeRunLock(db);
    return code;
  } finally {
    await db.end();
  }
}

if (import.meta.main) {
  try {
    process.exitCode = await main((line) => console.log(line));
  } catch (error) {
    console.error(`The trials did not run: ${reason(error)}`);
    process.exitCode = 1;
  }
}
