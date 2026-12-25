// The Google sign-in trials of design 0003, section 14, items 9 to 11, and G-5. A person
// signs in with Google in a browser; this prepares the account before and checks casa-test
// after. It never uses an emailed link or code. Everything it must remember stays in memory:
// nothing is written to disk. It prints PASS or FAIL lines, with no email, password, id,
// token, key or Supabase text.
//
//   node --env-file=.env.casa-test.local scripts/try-google.ts <command>
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import {
  adminClient,
  applyState,
  DUMMY_CAPTCHA_TOKEN,
  publicClient,
  randomPassword,
  removeById,
  TEST_DOMAIN,
  type AdminClient,
} from './lib/accounts.ts';
import { connect, connectionConfig } from './lib/db.ts';
import { assertCasaTest } from './lib/guard.ts';
import type { Queryable } from './lib/queryable.ts';
import { patiently } from './lib/rate-limit.ts';
import { freeRunLock, takeRunLock } from './lib/run-lock.ts';
import { Failed, reason } from './lib/safe.ts';

const COMMANDS = [
  'stranger',
  'stranger-signup',
  'customer',
  'staff',
  'inactive',
  'new',
  'reverse',
  'remove',
] as const;
type Command = (typeof COMMANDS)[number];
type MadeCase = 'stranger' | 'stranger-signup' | 'customer' | 'staff' | 'inactive';

const NAMES: Record<MadeCase, string> = {
  stranger: 'Google Trial Stranger',
  'stranger-signup': 'Google Trial Stranger',
  customer: 'Google Trial Customer',
  staff: 'Google Trial Staff',
  inactive: 'Google Trial Inactive',
};
const MADE_UP_PHONE = '0900 000 0000';
/** In app_metadata, which a signed-in person cannot change. `remove` goes by it. */
const MARK = { try_google: true };
const MAY_REMAIN = 'The account may still be there: run remove.';
const RESET_CODE_NOTE =
  'NOTE: a reset code asked for before Google can still be typed with the email until it ' +
  'expires. Known and accepted: 0003, section 7.';

const USAGE = [
  'Use: node --env-file=.env.casa-test.local scripts/try-google.ts <command>',
  '  stranger         item 9: an unverified account that the real owner then claims with Google',
  '  stranger-signup  item 9b: the same, made by a public sign-up, which sends one real email',
  '  customer         item 11: a verified customer signs in with Google',
  '  staff            item 11: a verified receptionist signs in with Google',
  '  inactive         item 11: a switched-off account signs in with Google',
  '  new              G-5: an address with no account signs in with Google',
  '  reverse          item 9c: a public sign-up against the Google-only account left by "new"',
  '  remove           deletes a trial account that an interrupted run left behind',
];

/** What the script cannot see. */
const BY_EYE: Record<Exclude<Command, 'remove'>, string[]> = {
  stranger: ['Google sign-in ended on My appointments.'],
  'stranger-signup': [
    'The confirmation email arrived. Do not open its link.',
    'Google sign-in ended on My appointments.',
  ],
  customer: ['Both Google sign-ins ended on My appointments (G-8).'],
  staff: ['Google sign-in ended on the Reception home page.'],
  inactive: [
    'The browser showed the inactive message.',
    'After a reload, and after typing a home address, no signed-in content showed.',
  ],
  new: ['Google sign-in ended on My appointments.', 'No confirmation email arrived.'],
  reverse: ['No email arrived because of this sign-up.'],
};

export class Stopped extends Failed {
  constructor() {
    super('Stopped by Ctrl+C.');
  }
}

export interface Deps {
  /** Connects, takes the run lock, does the work, and lets both go. */
  withDb<T>(work: (db: Queryable) => Promise<T>): Promise<T>;
  admin: AdminClient;
  publicClient: typeof publicClient;
  /** Whether a person is typing at a real terminal. */
  terminal: boolean;
  /** Does not show what is typed. */
  askHidden(question: string): Promise<string>;
  ask(question: string): Promise<string>;
  print(line: string): void;
}

/** Held, broken, or null when the answer was lost and nothing is proven either way. */
type Line = [boolean | null, string];

interface Judgement {
  lines: Line[];
  /** The thing being judged has happened, so a broken line cannot be judged again. */
  final: boolean;
  /** Said beside the result. Neither a pass nor a failure. */
  note?: string;
}

interface Account {
  id: string;
  created_at: Date;
  verified: boolean;
  has_password: boolean;
  providers: string[];
  has_profile: boolean;
  marked: boolean;
  trial_name: boolean;
  role: string | null;
  name: string | null;
  google_name: boolean;
  never_mailed: boolean;
  phone_empty: boolean;
  is_active: boolean | null;
  customers: number;
}

/** What could let somebody in. Compared and counted, never printed. */
interface State {
  tokens: string[];
  confirmation_token: string;
  recovery_token: string;
  email_change: string;
  email_change_token_new: string;
  email_change_token_current: string;
  identities: string[];
  mfa_factors: number;
  session_ids: string[];
  session_methods: string[];
}

async function readAccount(db: Queryable, email: string): Promise<Account | undefined> {
  // google_name repeats the trimming of the sign-up trigger (migration 2).
  const { rows } = await db.query(
    `select u.id,
            u.created_at,
            u.email_confirmed_at is not null as verified,
            coalesce(u.encrypted_password, '') <> '' as has_password,
            array(select i.provider::text from auth.identities i
                  where i.user_id = u.id order by 1) as providers,
            p.id is not null as has_profile,
            coalesce(u.raw_app_meta_data ->> 'try_google', '') = 'true' as marked,
            coalesce(u.raw_user_meta_data ->> 'name', '') = $2 as trial_name,
            p.role,
            p.name,
            coalesce(
              btrim(regexp_replace(coalesce(u.raw_user_meta_data ->> 'name', ''),
                                   '[[:cntrl:]]+', ' ', 'g')) <> ''
              and p.name = left(btrim(regexp_replace(u.raw_user_meta_data ->> 'name',
                                                     '[[:cntrl:]]+', ' ', 'g')), 255),
              false) as google_name,
            u.confirmation_sent_at is null as never_mailed,
            p.phone is null as phone_empty,
            p.is_active,
            (select count(*)::int from app.customers c where c.user_id = u.id) as customers
     from auth.users u left join app.profiles p on p.id = u.id
     where lower(u.email) = $1`,
    [email, NAMES.stranger],
  );
  if (rows.length > 1) throw new Failed('There is more than one account with that address.');
  return rows[0] as unknown as Account | undefined;
}

async function readState(db: Queryable, id: string): Promise<State> {
  const { rows } = await db.query(
    `select array(select t.token_type::text || ':' || t.token_hash from auth.one_time_tokens t
                  where t.user_id = u.id order by 1) as tokens,
            coalesce(u.confirmation_token, '') as confirmation_token,
            coalesce(u.recovery_token, '') as recovery_token,
            coalesce(u.email_change, '') as email_change,
            coalesce(u.email_change_token_new, '') as email_change_token_new,
            coalesce(u.email_change_token_current, '') as email_change_token_current,
            array(select i.provider::text || ':' || coalesce(i.email, '') from auth.identities i
                  where i.user_id = u.id order by 1) as identities,
            (select count(*)::int from auth.mfa_factors f where f.user_id = u.id) as mfa_factors,
            array(select s.id::text from auth.sessions s
                  where s.user_id = u.id order by s.id) as session_ids,
            array(select coalesce((select string_agg(distinct a.authentication_method::text, ',')
                                   from auth.mfa_amr_claims a where a.session_id = s.id), '')
                  from auth.sessions s where s.user_id = u.id order by s.id) as session_methods
     from auth.users u where u.id = $1`,
    [id],
  );
  if (!rows[0]) throw new Failed('The account is gone.');
  return rows[0] as unknown as State;
}

const find = (deps: Deps, email: string) => deps.withDb((db) => readAccount(db, email));
const state = (deps: Deps, id: string) => deps.withDb((db) => readState(db, id));

/** The database's clock, a few seconds back for the difference with Auth's. */
async function runStart(deps: Deps): Promise<number> {
  const { rows } = await deps.withDb((db) => db.query('select now() as now'));
  return new Date(rows[0].now as Date).getTime() - 5000;
}

const words = (error: unknown) => {
  const short = reason(error);
  return short === 'status 0' ? 'the connection dropped (status 0)' : short;
};

function report(deps: Deps, lines: Line[]): void {
  for (const [held, what] of lines) {
    deps.print(held ? `PASS     ${what}` : `FAIL     ${held === null ? 'not proven: ' : ''}${what}`);
  }
}

const fail = (deps: Deps, what: string) => report(deps, [[false, what]]);

/**
 * Runs one check. It is offered again while the thing judged has not happened, or an answer
 * was lost. A broken line after it has happened is final, so a second look cannot hide it.
 */
async function checked(deps: Deps, check: () => Promise<Judgement>): Promise<boolean> {
  for (;;) {
    try {
      const { lines, final, note } = await check();
      report(deps, lines);
      if (note) deps.print(note);
      if (lines.every(([held]) => held === true)) return true;
      if (final && lines.some(([held]) => held === false)) {
        deps.print('This result is final for this run.');
        return false;
      }
    } catch (error) {
      if (error instanceof Stopped) throw error;
      report(deps, [[null, `the check could not run: ${words(error)}`]]);
    }
    const answer = await deps.ask('Press Enter to check again, or type done to finish: ');
    if (answer.trim().toLowerCase() === 'done') return false;
  }
}

const signedIn = (deps: Deps) =>
  deps.ask(
    'Now, in the browser, press "Continue with Google" and choose that same account.\n' +
      'Press Enter here when you have signed in with Google: ',
  );

/** A password sign-in that must be refused with `expected`. */
async function refused(
  deps: Deps,
  email: string,
  password: string,
  expected: 'invalid_credentials' | 'email_not_confirmed',
  what: string,
): Promise<Line> {
  const client = deps.publicClient();
  const { data, error } = await patiently(() =>
    client.signInWithPassword({
      email,
      password,
      options: { captchaToken: DUMMY_CAPTCHA_TOKEN },
    }),
  );
  // Any other answer means Supabase never judged the password.
  if (error && !['invalid_credentials', 'email_not_confirmed'].includes(error.code ?? '')) {
    return [null, `${what} (${words(error)})`];
  }
  return [!data?.session && error?.code === expected, what];
}

const isStranger = (name: MadeCase) => name === 'stranger' || name === 'stranger-signup';

async function mark(deps: Deps, id: string) {
  const { error } = await deps.admin.auth.admin.updateUserById(id, { app_metadata: MARK });
  if (error) throw error;
}

/** Changes role and records in one transaction. */
async function setState(deps: Deps, email: string, role: 'receptionist' | 'customer', on = true) {
  await deps.withDb(async (db) => {
    await db.query('begin');
    try {
      await applyState(db, email, { role, active: on });
      await db.query('commit');
    } catch (error) {
      await db.query('rollback');
      throw error;
    }
  });
}

/** The public sign-up, as a stranger would make it. It sends a confirmation email. */
async function publicSignUp(deps: Deps, email: string, password: string) {
  const client = deps.publicClient();
  const { error } = await patiently(() =>
    client.signUp({
      email,
      password,
      options: {
        captchaToken: DUMMY_CAPTCHA_TOKEN,
        data: { name: NAMES['stranger-signup'], phone: MADE_UP_PHONE },
      },
    }),
  );
  if (error) throw error;
}

async function create(deps: Deps, name: MadeCase, email: string, password: string) {
  if (name === 'stranger-signup') return publicSignUp(deps, email, password);
  const { admin } = deps;
  const user_metadata = { name: NAMES[name] };
  // Neither call sends email.
  const { error } =
    name === 'stranger'
      ? await admin.auth.admin.generateLink({
          type: 'signup',
          email,
          password,
          options: { data: { ...user_metadata, phone: MADE_UP_PHONE } },
        })
      : await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata,
          app_metadata: MARK,
        });
  if (error) throw error;
  if (name === 'staff') await setState(deps, email, 'receptionist');
  if (name === 'inactive') await setState(deps, email, 'customer', false);
}

/**
 * Marks the new account and, for a stranger, gives it a recovery token to be cleared.
 * Returns whether the emailed code that came with it has 10 digits, and nothing else of it.
 */
async function finishCreating(deps: Deps, name: MadeCase, email: string, account: Account) {
  if (!account.marked) await mark(deps, account.id);
  if (!isStranger(name)) return false;
  // Sends nothing. By Auth's source it replaces only an earlier recovery token.
  const { data, error } = await deps.admin.auth.admin.generateLink({ type: 'recovery', email });
  if (error) throw error;
  return /^\d{10}$/.test(data.properties?.email_otp ?? '');
}

/** Whether the account is as the case needs it, before anyone signs in. */
async function prepared(
  deps: Deps,
  name: MadeCase,
  email: string,
  password: string,
  longCodes: boolean,
): Promise<Judgement> {
  const account = await find(deps, email);
  if (!account) return { final: false, lines: [[false, 'prepared: the account is there']] };

  if (isStranger(name)) {
    const now = await state(deps, account.id);
    const has = (type: string) => now.tokens.some((token) => token.startsWith(`${type}:`));
    return {
      final: false,
      lines: [
        [!account.verified, 'prepared: unverified'],
        [has('confirmation_token'), 'prepared: a confirmation token exists (the control)'],
        [has('recovery_token'), 'prepared: a recovery token exists, to be cleared'],
        [longCodes, 'prepared: emailed codes have 10 digits'],
        [now.session_ids.length === 0, 'prepared: no session'],
        await refused(
          deps,
          email,
          password,
          'email_not_confirmed',
          'prepared: P1 gives email_not_confirmed',
        ),
      ],
    };
  }
  const role = name === 'staff' ? 'receptionist' : 'customer';
  return {
    final: false,
    lines: [
      [
        account.has_profile &&
          account.verified &&
          account.role === role &&
          account.is_active === (name !== 'inactive') &&
          account.customers === (name === 'staff' ? 0 : 1),
        `prepared: a verified ${role}${name === 'inactive' ? ', switched off' : ''}`,
      ],
    ],
  };
}

const NO_GOOGLE =
  'no Google sign-in reached this account: check the address first, then that you signed in';

async function afterGoogle(
  deps: Deps,
  name: MadeCase,
  email: string,
  password: string,
  before: Account,
): Promise<Judgement> {
  const now = await find(deps, email);
  if (!now) return { final: true, lines: [[false, 'the account is still there']] };
  const google = now.providers.includes('google');
  const sameId: Line = [now.id === before.id, 'same user id as before'];

  if (!isStranger(name)) {
    if (!google) return { final: false, lines: [[false, NO_GOOGLE]] };
    const lines: Line[] = [
      sameId,
      [now.role === before.role, 'the role is unchanged'],
      [now.name === before.name, 'the name is unchanged'],
      [now.customers === before.customers, 'the number of customer records is unchanged'],
    ];
    if (name === 'inactive') {
      lines.push([now.is_active === false, 'the account is still switched off']);
    }
    return { final: true, lines };
  }

  if (!google && !now.verified) return { final: false, lines: [[false, NO_GOOGLE]] };
  const left = await state(deps, now.id);
  const lines: Line[] = [
    sameId,
    [now.verified, 'the account is verified'],
    [now.role === 'customer', 'the role is customer'],
    [now.providers.join() === 'google', 'Google is the only sign-in method'],
    [!now.has_password, 'no stored password'],
    [left.tokens.length === 0, 'every emailed link is dead (no one-time token is left)'],
    [!left.confirmation_token, 'no confirmation link is left'],
    [
      !left.email_change && !left.email_change_token_new && !left.email_change_token_current,
      'no email change is pending',
    ],
    [left.mfa_factors === 0, 'no second factor was added'],
    [
      left.session_methods.every((method) => method === 'oauth'),
      'no session from anything but Google',
    ],
    await refused(deps, email, password, 'invalid_credentials', 'P1 now gives invalid_credentials'),
  ];
  if (!google) lines.unshift([false, NO_GOOGLE]);
  // Auth clears the token rows when Google claims the account, but not this column.
  return { final: true, lines, note: left.recovery_token ? RESET_CODE_NOTE : undefined };
}

/** Asks first. 'failed' means a deletion was wanted and did not happen. */
async function offerRemoval(deps: Deps, id: string): Promise<'removed' | 'kept' | 'failed'> {
  let failed = false;
  for (;;) {
    const answer = await deps.ask(
      "This deletes the tester's account from casa-test: its sign-in (Google link included), " +
        'its profile, and any customer record.\nType yes to delete it, or press Enter to keep it: ',
    );
    if (answer.trim() !== 'yes') return failed ? 'failed' : 'kept';
    try {
      await deps.withDb((db) => removeById(db, deps.admin, id, true));
      report(deps, [[true, 'the account was removed']]);
      return 'removed';
    } catch (error) {
      failed = true;
      fail(deps, `the account was not removed: ${words(error)}`);
    }
  }
}

/** A staff account must not stay staff at a tester's own address. */
async function demote(deps: Deps, email: string): Promise<boolean> {
  try {
    await setState(deps, email, 'customer');
    if ((await find(deps, email))?.has_profile) {
      report(deps, [[true, 'the kept account is a customer again, not staff']]);
    }
    return true;
  } catch (error) {
    fail(
      deps,
      `WARNING: a staff account may still be there at the tester's address (${words(error)}).`,
    );
    deps.print(MAY_REMAIN);
    return false;
  }
}

/**
 * The one way out after an account may have been made. `ours` says whether this run may
 * delete what is there. Returns false when something was left that should not be.
 */
async function cleanUp(
  deps: Deps,
  email: string,
  ours: (account: Account) => boolean,
  { fresh = false, staff = false } = {},
): Promise<boolean> {
  for (;;) {
    try {
      const account = await find(deps, email);
      if (!account) return true;
      if (!ours(account)) {
        fail(deps, 'an account is there that this run did not make: it was left alone');
        return false;
      }
      if (fresh && !account.marked) await mark(deps, account.id);
      const outcome = await offerRemoval(deps, account.id);
      if (outcome === 'removed') return true;
      deps.print(outcome === 'kept' ? 'The account was kept. "remove" deletes it.' : MAY_REMAIN);
      const safe = staff || account.role === 'receptionist' ? await demote(deps, email) : true;
      return outcome === 'kept' && safe;
    } catch (error) {
      fail(deps, `the clean-up did not finish: ${words(error)}`);
      const answer = await deps
        .ask('Press Enter to try the clean-up again, or type done to finish: ')
        .catch(() => 'done');
      if (answer.trim().toLowerCase() === 'done') {
        deps.print(MAY_REMAIN);
        if (staff) await demote(deps, email);
        return false;
      }
    }
  }
}

function byEye(deps: Deps, command: Exclude<Command, 'remove'>) {
  for (const line of BY_EYE[command]) deps.print(`CHECK BY EYE: ${line}`);
  deps.print('Exit 0 does not cover the CHECK BY EYE lines.');
}

/** Runs the trial itself. Whatever stops it, the caller still cleans up. */
async function trial(deps: Deps, work: () => Promise<boolean>): Promise<boolean> {
  try {
    return await work();
  } catch (error) {
    fail(deps, `the trial stopped: ${words(error)}`);
    return false;
  }
}

const masked = (email: string) => {
  const [name, domain] = email.split('@');
  return `${name[0]}***${name.at(-1)}@${domain}`;
};

async function madeCase(deps: Deps, name: MadeCase, email: string): Promise<boolean> {
  const started = await runStart(deps);
  const refuseExisting = async () => {
    if (await find(deps, email)) {
      throw new Failed(
        'There is already an account with that address. If a trial left it, run "remove".',
      );
    }
  };
  await refuseExisting();
  const sends = name === 'stranger-signup';
  if (sends) {
    const answer = await deps.ask(
      `This sends one real confirmation email to ${masked(email)}. Do not open the link in it.\n` +
        'Type yes to send it: ',
    );
    if (answer.trim() !== 'yes') throw new Failed('Not confirmed: nothing was sent or made.');
    await refuseExisting();
  }

  const password = randomPassword();
  const passed = await trial(deps, async () => {
    await create(deps, name, email, password);
    const before = await find(deps, email);
    if (!before) {
      throw new Failed(
        sends
          ? 'Supabase reported success but made no account, so there is nothing to try.'
          : 'The account was not found after it was made.',
      );
    }
    if (before.created_at.getTime() < started) {
      throw new Failed('The account there is older than this run.');
    }
    const longCodes = await finishCreating(deps, name, email, before);
    const ready = () => prepared(deps, name, email, password, longCodes);
    if (!(await checked(deps, ready))) return false;
    if (sends) deps.print('Do not open the link in the email that was just sent.');
    await signedIn(deps);
    if (name === 'customer') {
      await deps.ask(
        'Sign out in the app, sign in with Google once more (G-8), then press Enter: ',
      );
    }
    const held = await checked(deps, () => afterGoogle(deps, name, email, password, before));
    byEye(deps, name);
    return held;
  });
  const cleaned = await cleanUp(
    deps,
    email,
    (account) => account.created_at.getTime() >= started,
    { fresh: true, staff: name === 'staff' },
  );
  return passed && cleaned;
}

const googleOnly = (account: Account) =>
  !account.has_password && account.providers.join() === 'google';

async function newCase(deps: Deps, email: string): Promise<boolean> {
  const started = await runStart(deps);
  const earlier = await find(deps, email);
  if (earlier) deps.print('There is already an account with that address: checking it as it is.');

  const passed = await trial(deps, async () => {
    if (!earlier) await signedIn(deps);
    const held = await checked(deps, async () => {
      const now = await find(deps, email);
      if (!now) return { final: false, lines: [[false, NO_GOOGLE]] };
      return {
        final: true,
        lines: [
          [now.verified, 'the account is verified'],
          [now.role === 'customer', 'the role is customer'],
          [now.customers === 1, 'there is one customer record'],
          [now.google_name, 'the profile has the Google name'],
          [now.phone_empty, 'the phone is empty'],
          [!now.has_password, 'no stored password'],
          [now.providers.join() === 'google', 'Google is the only sign-in method'],
          [now.never_mailed, 'no confirmation email was sent'],
        ],
      };
    });
    byEye(deps, 'new');
    return held;
  });
  // An account from before this run is only offered when Google alone made it.
  if (earlier && !(googleOnly(earlier) && earlier.role === 'customer')) return passed;
  const cleaned = await cleanUp(
    deps,
    email,
    (account) => (earlier ? account.id === earlier.id : account.created_at.getTime() >= started),
    { fresh: !earlier },
  );
  return passed && cleaned;
}

/** A public sign-up and sign-in against a Google-only account must change nothing. */
async function reversed(
  deps: Deps,
  email: string,
  password: string,
  before: Account,
  was: State,
): Promise<Judgement> {
  const client = deps.publicClient();
  const signUp = await patiently(() =>
    client.signUp({ email, password, options: { captchaToken: DUMMY_CAPTCHA_TOKEN } }),
  );
  const noSession = 'the public sign-up made no session';
  // Any other error means Supabase never judged the sign-up.
  const judged =
    !signUp.error || ['user_already_exists', 'email_exists'].includes(signUp.error.code ?? '');
  const lines: Line[] = [
    judged
      ? [!signUp.data?.session, noSession]
      : [null, `${noSession} (${words(signUp.error)})`],
    await refused(deps, email, password, 'invalid_credentials', 'P2 is refused'),
  ];
  const now = await find(deps, email);
  if (!now) return { final: true, lines: [[false, 'the account is still there']] };
  const is = await state(deps, now.id);
  const same = (key: keyof State) => String(is[key]) === String(was[key]);
  lines.push(
    [now.id === before.id, 'same user id as before'],
    [!now.has_password, 'no stored password was added'],
    [now.providers.join() === 'google', 'Google is still the only sign-in method'],
    [same('identities'), 'the identities are unchanged'],
    [is.session_ids.every((id) => was.session_ids.includes(id)), 'no new session'],
    [same('tokens'), 'no one-time token was added or changed'],
    [
      same('confirmation_token') &&
        same('recovery_token') &&
        same('email_change') &&
        same('email_change_token_new') &&
        same('email_change_token_current'),
      'no pending link or email change was added or changed',
    ],
  );
  return { final: true, lines };
}

async function reverseCase(deps: Deps, email: string): Promise<boolean> {
  const before = await find(deps, email);
  if (!before || !googleOnly(before) || before.role !== 'customer') {
    throw new Failed('This needs the Google-only customer account that "new" leaves. Run "new".');
  }
  const was = await state(deps, before.id);
  const password = randomPassword();
  const passed = await trial(deps, async () => {
    const held = await checked(deps, () => reversed(deps, email, password, before, was));
    byEye(deps, 'reverse');
    return held;
  });
  const cleaned = await cleanUp(deps, email, (account) => account.id === before.id);
  return passed && cleaned;
}

async function removeCase(deps: Deps, email: string): Promise<boolean> {
  const account = await find(deps, email);
  // The last is a stranger whose mark never got through: nobody has ever signed in to it.
  const ours = (found: Account) =>
    found.marked ||
    !found.has_profile ||
    (!found.verified && !found.providers.includes('google') && found.trial_name);
  if (!account || !ours(account)) {
    throw new Failed('There is no account with that address that a trial made.');
  }
  return cleanUp(deps, email, ours);
}

async function testerEmail(deps: Deps, command: Command): Promise<string> {
  const read = async (question: string) => (await deps.askHidden(question)).trim().toLowerCase();
  const email = await read(
    "The tester's own Gmail address, exactly as their Google account shows it " +
      '(it does not show as you type): ',
  );
  if (email.endsWith(`@${TEST_DOMAIN}`)) throw new Failed('The shared test accounts are refused.');
  if (!/^[^\s@+]+@(gmail|googlemail)\.com$/.test(email)) {
    throw new Failed('That is not a plain Gmail address. "+" addresses are refused.');
  }
  if ((await read('The same address again: ')) !== email) {
    throw new Failed('The two entries are not the same.');
  }
  if (command !== 'remove') {
    const agreed = await deps.ask(
      'Is this your own address, or has its owner agreed? Type yes to go on: ',
    );
    if (agreed.trim() !== 'yes') throw new Failed('Not confirmed: nothing was made.');
  }
  return email;
}

/** The command, only when it is the one argument and known. Never echoes what was typed. */
const commandIn = (args: string[]) =>
  args.length === 1 ? COMMANDS.find((known) => known === args[0]) : undefined;

function printUsage(print: (line: string) => void) {
  for (const line of USAGE) print(line);
}

export async function run(args: string[], deps: Deps): Promise<number> {
  const command = commandIn(args);
  if (!command) {
    printUsage(deps.print);
    return 1;
  }
  const cases: Record<Command, (email: string) => Promise<boolean>> = {
    stranger: (email) => madeCase(deps, 'stranger', email),
    'stranger-signup': (email) => madeCase(deps, 'stranger-signup', email),
    customer: (email) => madeCase(deps, 'customer', email),
    staff: (email) => madeCase(deps, 'staff', email),
    inactive: (email) => madeCase(deps, 'inactive', email),
    new: (email) => newCase(deps, email),
    reverse: (email) => reverseCase(deps, email),
    remove: (email) => removeCase(deps, email),
  };
  try {
    if (!deps.terminal) throw new Failed('Run this in a real terminal, such as PowerShell.');
    return (await cases[command](await testerEmail(deps, command))) ? 0 : 1;
  } catch (error) {
    fail(deps, words(error));
    return 1;
  }
}

async function withDb<T>(work: (db: Queryable) => Promise<T>): Promise<T> {
  // A connection for each step: one left idle while a person signs in may drop.
  const db = await connect();
  db.on('error', () => {});
  try {
    await takeRunLock(db);
    const result = await work(db);
    await freeRunLock(db);
    return result;
  } finally {
    await db.end();
  }
}

/**
 * Ctrl+C between questions is remembered and answered at the next one, so clean-up runs.
 * A second one means a call is hanging: it says what may be left and ends the script.
 */
export function interrupts(print: (line: string) => void, exit: (code: number) => void) {
  let waiting = false;
  return {
    press() {
      if (!waiting) {
        waiting = true;
        return;
      }
      print(MAY_REMAIN);
      exit(1);
    },
    take() {
      const was = waiting;
      waiting = false;
      return was;
    },
  };
}

const keys = interrupts(
  (line) => console.log(line),
  (code) => process.exit(code),
);

async function ask(question: string, output: NodeJS.WritableStream = process.stdout) {
  if (keys.take()) throw new Stopped();
  const prompt = createInterface({ input: process.stdin, output, terminal: true });
  const stop = new AbortController();
  prompt.on('SIGINT', () => stop.abort());
  try {
    return await prompt.question(question, { signal: stop.signal });
  } catch (error) {
    if (stop.signal.aborted) throw new Stopped();
    throw error;
  } finally {
    prompt.close();
  }
}

async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  try {
    return await ask('', nowhere);
  } finally {
    process.stdout.write('\n');
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  // The usage needs no settings and touches nothing.
  if (!commandIn(args)) {
    printUsage((line) => console.log(line));
    return 1;
  }
  assertCasaTest();
  const admin = adminClient();
  publicClient();
  connectionConfig();
  process.on('SIGINT', keys.press);
  return run(args, {
    withDb,
    admin,
    publicClient,
    terminal: process.stdin.isTTY === true,
    askHidden,
    ask: (question) => ask(question),
    print: (line) => console.log(line),
  });
}

if (import.meta.main) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error(`FAIL     ${words(error)}`);
    process.exitCode = 1;
  }
}
