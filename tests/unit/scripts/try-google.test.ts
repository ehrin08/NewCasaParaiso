// The Google trial helper against a made-up casa-test held in memory. No network.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { interrupts, run, Stopped, type Deps } from '../../../scripts/try-google.ts';
import { fakeDb, type Statement } from './fake-db.ts';

const EMAIL = 'trial.person@gmail.com';
const STARTED = new Date('2026-12-25T10:00:00Z');
const LATER = new Date('2026-12-25T10:00:30Z');
const EARLIER = new Date('2026-12-20T10:00:00Z');
const HASH = 'ab12'.repeat(14);
const CODE = '0123456789';
const NOTE =
  'NOTE: a reset code asked for before Google can still be typed with the email until it ' +
  'expires. Known and accepted: 0003, section 7.';

interface Account {
  id: string;
  created_at: Date;
  verified: boolean;
  has_password: boolean;
  providers: string[];
  has_profile: boolean;
  marked: boolean;
  /** The sign-up name is the stranger's made-up one. */
  trial_name: boolean;
  role: string | null;
  name: string | null;
  google_name: boolean;
  never_mailed: boolean;
  phone_empty: boolean;
  is_active: boolean | null;
  customers: number;
  // Read by the second query.
  tokens: string[];
  confirmation_token: string;
  recovery_token: string;
  email_change: string;
  email_change_token_new: string;
  email_change_token_current: string;
  identity_emails: string;
  mfa_factors: number;
  sessions: { id: string; method: string }[];
}

const account = (changes: Partial<Account> = {}): Account => ({
  id: 'user-id-1',
  created_at: EARLIER,
  verified: true,
  has_password: false,
  providers: ['google'],
  has_profile: true,
  marked: false,
  trial_name: false,
  role: 'customer',
  name: 'Google Given Name',
  google_name: true,
  never_mailed: true,
  phone_empty: true,
  is_active: true,
  customers: 1,
  tokens: [],
  confirmation_token: '',
  recovery_token: '',
  email_change: '',
  email_change_token_new: '',
  email_change_token_current: '',
  identity_emails: 'own',
  mfa_factors: 0,
  sessions: [],
  ...changes,
});

type Now = Account | undefined;

interface Options {
  /** The account that is there before the run. */
  existing?: Account;
  /** What the person's Google sign-in does, at each "Press Enter". */
  google?: (now: Now, attempt: number) => Now;
  /** What to type when asked to delete. */
  remove?: string[];
  emails?: string[];
  consent?: string;
  send?: string;
  terminal?: boolean;
  /** Makes a public sign-in or sign-up answer with this instead. */
  signIn?: (password: string, now: Now) => unknown;
  signUp?: (now: Now) => unknown;
  /** Changes what was just made. */
  made?: (now: Account) => void;
  createError?: unknown;
  /** The account is made, but the answer is lost. */
  lostCreate?: boolean;
  /** The emailed code that comes with the recovery link. */
  code?: string;
  deleteErrors?: unknown[];
  /** Answers to "check again, or type done" and "clean-up again". */
  again?: string[];
  /** Database work that fails, by its number from 1. */
  dbFails?: (call: number, now: Now) => boolean;
  /** A question at which Ctrl+C is pressed. */
  ctrlC?: string;
  ctrlCTimes?: number;
}

function world(options: Options = {}) {
  let now: Now = options.existing ? { ...options.existing } : undefined;
  let password = '';
  let attempt = 0;
  let dbCalls = 0;
  let stops = options.ctrlCTimes ?? 1;
  const lines: string[] = [];
  const questions: string[] = [];
  const passwords: string[] = [];
  const calls: string[] = [];
  const emails = [...(options.emails ?? [EMAIL, EMAIL])];
  const remove = [...(options.remove ?? [''])];
  const again = [...(options.again ?? [])];
  const deleteErrors = [...(options.deleteErrors ?? [])];

  const db = fakeDb(({ text, values }: Statement) => {
    if (text.includes('pg_try_advisory_lock')) return [{ locked: true }];
    if (text === 'select now() as now') return [{ now: STARTED }];
    if (!now) return [];
    if (text.includes('auth.one_time_tokens')) {
      return [
        {
          ...now,
          identities: now.providers.map((p) => `${p}:${now!.identity_emails}`),
          session_ids: now.sessions.map((s) => s.id),
          session_methods: now.sessions.map((s) => s.method),
        },
      ];
    }
    if (text.startsWith('select u.id')) return [{ ...now }];
    if (text.startsWith('update app.profiles set is_active')) now.is_active = values[1] as boolean;
    if (text.startsWith('update app.profiles set role')) now.role = values[1] as string;
    if (text.startsWith('delete from app.customers')) now.customers = 0;
    if (text.startsWith('insert into app.customers')) now.customers = 1;
    if (text.startsWith('delete from app.profiles')) now.has_profile = false;
    return [];
  });

  const make = (changes: Partial<Account>) => {
    now = account({
      created_at: LATER,
      providers: ['email'],
      has_password: true,
      google_name: false,
      ...changes,
    });
    options.made?.(now);
  };
  const unverified = (name: string) =>
    make({
      verified: false,
      phone_empty: false,
      name,
      never_mailed: false,
      tokens: [`confirmation_token:${HASH}`],
      confirmation_token: HASH,
      trial_name: name === 'Google Trial Stranger',
    });
  const lost = { status: 0, message: `lost ${EMAIL}` };

  const admin = {
    auth: {
      admin: {
        async generateLink(input: {
          type: string;
          password?: string;
          options?: { data: { name: string } };
        }) {
          calls.push(`generateLink ${input.type}`);
          if (input.type === 'recovery') {
            now!.tokens = [...now!.tokens, `recovery_token:${HASH}`];
            now!.recovery_token = HASH;
            return { data: { properties: { email_otp: options.code ?? CODE } }, error: null };
          }
          if (options.createError) return { data: {}, error: options.createError };
          password = input.password!;
          passwords.push(password);
          unverified(input.options!.data.name);
          return { data: {}, error: options.lostCreate ? lost : null };
        },
        async createUser(input: {
          password: string;
          user_metadata: { name: string };
          app_metadata: { try_google: boolean };
        }) {
          calls.push('createUser');
          if (options.createError) return { data: {}, error: options.createError };
          password = input.password;
          passwords.push(password);
          make({ name: input.user_metadata.name, marked: input.app_metadata.try_google });
          return { data: {}, error: options.lostCreate ? lost : null };
        },
        async updateUserById(_id: string, input: { app_metadata: { try_google: boolean } }) {
          calls.push('mark');
          now!.marked = input.app_metadata.try_google;
          return { data: {}, error: null };
        },
        async deleteUser() {
          calls.push('deleteUser');
          const error = deleteErrors.shift() ?? null;
          if (!error) now = undefined;
          return { error };
        },
      },
    },
  };

  const publicClient = () => ({
    async signInWithPassword(input: { password: string }) {
      calls.push('signIn');
      passwords.push(input.password);
      const forced = options.signIn?.(input.password, now);
      if (forced) return forced;
      const right = !!now?.has_password && input.password === password;
      const code = !right ? 'invalid_credentials' : now!.verified ? undefined : 'email_not_confirmed';
      return { data: { session: code ? null : {} }, error: code ? { code, status: 400 } : null };
    },
    async signUp(input: { password: string; options: { data?: { name: string } } }) {
      calls.push('signUp');
      passwords.push(input.password);
      const forced = options.signUp?.(now);
      if (forced) return forced;
      if (!now) {
        password = input.password;
        unverified(input.options.data!.name);
      }
      return { data: { session: null }, error: options.lostCreate ? lost : null };
    },
  });

  const deps = {
    withDb: async <T>(work: (client: typeof db) => Promise<T>) => {
      dbCalls += 1;
      if (options.dbFails?.(dbCalls, now)) throw Object.assign(new Error(EMAIL), { status: 0 });
      return work(db);
    },
    admin,
    publicClient,
    terminal: options.terminal ?? true,
    async askHidden(question: string) {
      questions.push(question);
      return emails.shift() ?? '';
    },
    async ask(question: string) {
      questions.push(question);
      if (options.ctrlC && question.includes(options.ctrlC) && stops > 0) {
        stops -= 1;
        throw new Stopped();
      }
      if (question.includes('owner agreed')) return options.consent ?? 'yes';
      if (question.includes('send it')) return options.send ?? 'yes';
      if (question.includes('Type yes to delete')) return remove.shift() ?? '';
      const retry = question.includes('type done');
      const answer = retry ? (again.shift() ?? 'done') : '';
      if (answer === 'done') return answer;
      attempt += 1;
      if (options.google) now = options.google(now, attempt);
      return answer;
    },
    print: (line: string) => void lines.push(line),
  } as unknown as Deps;

  return {
    deps,
    db,
    lines,
    calls,
    questions,
    passwords,
    account: () => now,
    text: () => lines.join('\n'),
    shown: () => [...lines, ...questions].join('\n'),
    fails: () => lines.filter((line) => line.startsWith('FAIL')),
    asked: (part: string) => questions.filter((q) => q.includes(part)).length,
    wrote: () => db.texts().filter((t) => /^(insert|update|delete)/.test(t)),
  };
}

/** A Google sign-in to an account that was already verified. */
const linked = (now: Now, changes: Partial<Account> = {}) =>
  now && {
    ...now,
    providers: ['email', 'google'],
    sessions: [{ id: 's1', method: 'oauth' }],
    ...changes,
  };

/** What Supabase is expected to do to an unverified account. Its metadata becomes Google's. */
const claimed = (now: Now, changes: Partial<Account> = {}): Now =>
  now && {
    ...now,
    verified: true,
    has_password: false,
    providers: ['google'],
    tokens: [],
    confirmation_token: '',
    sessions: [{ id: 's1', method: 'oauth' }],
    ...changes,
  };

async function go(name: string, options: Options = {}) {
  const w = world(options);
  const code = await run([name], w.deps);
  return { ...w, code };
}

const signedInAsked = (w: { asked: (part: string) => number }) => w.asked('Continue with Google');
const MAY_REMAIN = 'The account may still be there: run remove';
const STRANGERS = ['stranger', 'stranger-signup'];

describe('arguments and the terminal', () => {
  test.each([[[]], [['nonsense']], [['stranger', EMAIL]], [[EMAIL]]])(
    'anything but one known command shows how to use it: %j',
    async (args) => {
      const w = world();
      expect(await run(args, w.deps)).toBe(1);
      expect(w.text()).toContain('stranger-signup');
      expect(w.text()).toContain('reverse');
      expect(w.text()).not.toContain('@');
      expect(w.questions).toEqual([]);
      expect(w.db.statements).toEqual([]);
    },
  );

  test('under plain Node with no command it loads and shows the usage', () => {
    const script = fileURLToPath(new URL('../../../scripts/try-google.ts', import.meta.url));
    const env = { ...process.env };
    delete env.SUPABASE_URL;
    delete env.DATABASE_URL;
    const ran = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    expect(ran.stdout).toContain('stranger-signup');
    expect(ran.status).toBe(1);
  });

  test('refuses without a real terminal, before asking anything', async () => {
    const w = await go('customer', { terminal: false });
    expect(w.fails()[0]).toContain('real terminal');
    expect(w.questions).toEqual([]);
    expect(w.db.statements).toEqual([]);
  });
});

describe('the address', () => {
  test.each([
    'owner@casa-test.invalid',
    'Customer@CASA-TEST.invalid',
    'someone@example.com',
    'some.one+trial@gmail.com',
    'not an address',
    '',
  ])('%j is refused before anything is read or made', async (email) => {
    const w = await go('customer', { emails: [email, email] });
    expect(w.code).toBe(1);
    expect(w.fails()).toHaveLength(1);
    expect(w.db.statements).toEqual([]);
    expect(w.calls).toEqual([]);
    if (email) expect(w.shown()).not.toContain(email);
  });

  test('two different entries are refused', async () => {
    const w = await go('customer', { emails: [EMAIL, 'other@gmail.com'] });
    expect(w.fails()[0]).toContain('not the same');
  });

  test('asks to type it as Google shows it', async () => {
    const w = await go('customer');
    expect(w.questions[0]).toContain('exactly as');
  });

  test.each(['stranger', 'stranger-signup', 'customer', 'staff', 'inactive', 'new', 'reverse'])(
    '%s needs a yes that the owner of the address agreed',
    async (name) => {
      const w = await go(name, { consent: '' });
      expect(w.code).toBe(1);
      expect(w.calls).toEqual([]);
      expect(w.db.statements).toEqual([]);
    },
  );

  test.each(['stranger', 'stranger-signup', 'customer', 'staff', 'inactive'])(
    '%s refuses an account it did not make, and never offers to delete it',
    async (name) => {
      const w = await go(name, { existing: account(), remove: ['yes'] });
      expect(w.code).toBe(1);
      expect(w.fails()[0]).toContain('already an account');
      expect(w.asked('Type yes to delete')).toBe(0);
      expect(w.asked('send it')).toBe(0);
      expect(w.calls).toEqual([]);
      expect(w.wrote()).toEqual([]);
    },
  );
});

describe.each(STRANGERS)('%s (item 9)', (name) => {
  const google = (now: Now) => claimed(now);

  test('passes when Google claims the account and nothing of the stranger is left', async () => {
    const w = await go(name, { google, remove: ['yes'] });
    expect(w.fails()).toEqual([]);
    expect(w.code).toBe(0);
    for (const part of [
      'email_not_confirmed',
      'a confirmation token exists',
      'no session',
      'same user id',
      'the account is verified',
      'role is customer',
      'emailed codes have 10 digits',
      'every emailed link is dead (no one-time token is left)',
      'no confirmation link is left',
      'no email change',
      'no second factor',
      'no session from anything but Google',
      'invalid_credentials',
      'no stored password',
      'Google is the only',
      'the account was removed',
      'CHECK BY EYE',
      'Exit 0 does not cover',
    ]) {
      expect(w.text()).toContain(part);
    }
    expect(w.calls).toContain('generateLink recovery');
    expect(w.calls).toContain('mark');
    expect(w.calls).not.toContain('verifyOtp');
    expect(w.lines).toContain(NOTE);
    expect(w.shown()).not.toContain(CODE);
    expect(w.shown()).not.toContain(HASH);
    expect(w.account()).toBeUndefined();
  });

  test.each([
    ['same user id', { id: 'u2' }],
    ['role is customer', { role: 'admin' }],
    ['no stored password', { has_password: true }],
    ['Google is the only', { providers: ['email', 'google'] }],
    ['every emailed link is dead', { tokens: [`confirmation_token:${HASH}`] }],
    ['every emailed link is dead', { tokens: [`recovery_token:${HASH}`] }],
    ['no confirmation link is left', { confirmation_token: HASH }],
    ['no email change', { email_change: 'x@y.z' }],
    ['no email change', { email_change_token_new: HASH }],
    ['no email change', { email_change_token_current: HASH }],
    ['no second factor', { mfa_factors: 1 }],
    ['no session from anything but Google', { sessions: [{ id: 's0', method: 'password' }] }],
    ['no session from anything but Google', { sessions: [{ id: 's0', method: '' }] }],
  ])('"%s" fails, and stays failed however often Enter is pressed', async (label, changes) => {
    let first = true;
    const w = await go(name, {
      // A second look would find everything clean.
      google: (now) => {
        const next = claimed(now, first ? (changes as Partial<Account>) : {});
        first = false;
        return next;
      },
      again: ['', '', ''],
    });
    expect(w.fails().join()).toContain(label);
    expect(w.text()).toContain('final');
    expect(w.asked('type done')).toBe(0);
    expect(w.code).toBe(1);
  });

  test('no note when no reset code is left', async () => {
    const w = await go(name, { google: (now) => claimed(now, { recovery_token: '' }) });
    expect(w.code).toBe(0);
    expect(w.text()).not.toContain('NOTE');
  });

  test('a 6-digit emailed code stops the trial before Google', async () => {
    const w = await go(name, { code: '012345' });
    expect(w.fails().join()).toContain('emailed codes have 10 digits');
    expect(signedInAsked(w)).toBe(0);
    expect(w.shown()).not.toContain('012345');
    expect(w.code).toBe(1);
  });

  test('P1 still signing in is final', async () => {
    const w = await go(name, {
      google,
      again: [''],
      signIn: (_p, now) => (now?.verified ? { data: { session: {} }, error: null } : undefined),
    });
    expect(w.fails()).toEqual([expect.stringContaining('invalid_credentials')]);
    expect(w.asked('type done')).toBe(0);
  });

  test('Enter before Google can be followed by a pass', async () => {
    const w = await go(name, {
      google: (now, attempt) => (attempt < 2 ? now : claimed(now)),
      again: [''],
    });
    expect(w.text()).toContain('check the address first');
    expect(w.code).toBe(0);
  });

  test('a lost sign-in answer is not proven, and can be checked again', async () => {
    let drop = true;
    const signIn = (_p: string, now: Now) => {
      if (!now?.verified || !drop) return undefined;
      drop = false;
      return { data: { session: null }, error: { status: 0, message: EMAIL } };
    };
    const w = await go(name, { google, signIn, again: [''] });
    expect(w.fails()).toEqual([expect.stringMatching(/not proven.*invalid_credentials.*status 0/)]);
    expect(w.code).toBe(0);
    expect(w.shown()).not.toContain(EMAIL);
  });

  test('a lost answer that is not asked for again is never a pass', async () => {
    const w = await go(name, {
      google,
      signIn: (_p, now) =>
        now?.verified ? { data: {}, error: { code: 'over_request_rate_limit_x' } } : undefined,
    });
    expect(w.fails().join()).toContain('not proven');
    expect(w.code).toBe(1);
  });

  test("a stranger's session before Google stops the trial", async () => {
    const w = await go(name, { made: (a) => (a.sessions = [{ id: 's0', method: 'password' }]) });
    expect(w.fails().join()).toContain('no session');
    expect(signedInAsked(w)).toBe(0);
    expect(w.asked('Type yes to delete')).toBe(1);
  });

  test('without the control token the trial stops', async () => {
    const w = await go(name, { made: (a) => (a.tokens = []) });
    expect(w.fails().join()).toContain('a confirmation token exists');
    expect(signedInAsked(w)).toBe(0);
  });
});

describe('stranger-signup (item 9b)', () => {
  test('shows a masked address and needs a typed yes before sending', async () => {
    for (const send of ['', 'y', 'no']) {
      const w = await go('stranger-signup', { send });
      expect(w.calls).toEqual([]);
      expect(w.code).toBe(1);
      const question = w.questions.find((q) => q.includes('send it'))!;
      expect(question).toContain('t***n@gmail.com');
      expect(question).toContain('real');
      expect(question).toContain('Do not open the link');
      expect(question).not.toContain(EMAIL);
      expect(w.text()).toContain('nothing was sent');
    }
  });

  test('looks again right before signing up, and leaves an account that appeared', async () => {
    const w = world({ remove: ['yes'] });
    const ask = w.deps.ask;
    let appeared = false;
    w.deps.ask = async (question) => {
      const answer = await ask(question);
      if (question.includes('send it')) appeared = true;
      return answer;
    };
    const query = w.db.query.bind(w.db);
    w.db.query = async (text, values) =>
      appeared && text.includes('select u.id')
        ? { rows: [{ ...account() }], rowCount: 1 }
        : query(text, values);
    expect(await run(['stranger-signup'], w.deps)).toBe(1);
    expect(w.calls).toEqual([]);
    expect(w.asked('Type yes to delete')).toBe(0);
  });

  test('never offers an account made before the run', async () => {
    const w = await go('stranger-signup', {
      made: (a) => (a.created_at = EARLIER),
      remove: ['yes'],
    });
    expect(w.asked('Type yes to delete')).toBe(0);
    expect(w.calls).not.toContain('deleteUser');
    expect(w.text()).toContain('did not make');
    expect(w.code).toBe(1);
  });

  test('success with no account is a failure in plain words', async () => {
    const w = await go('stranger-signup', {
      signUp: () => ({ data: { session: null }, error: null }),
    });
    expect(w.fails().join()).toContain('reported success but made no account');
    expect(signedInAsked(w)).toBe(0);
    expect(w.code).toBe(1);
  });
});

describe('customer, staff and inactive (items 11)', () => {
  const google = (now: Now) => linked(now);

  test('customer signs in twice, and nothing changes (G-8)', async () => {
    const w = await go('customer', { google });
    expect(w.fails()).toEqual([]);
    expect(w.code).toBe(0);
    expect(w.asked('once more')).toBe(1);
    expect(w.account()).toMatchObject({ name: 'Google Trial Customer', marked: true });
    expect(w.text()).toContain('CHECK BY EYE');
  });

  test('staff: a receptionist with no customer record, set in one transaction', async () => {
    const w = await go('staff', { google, remove: ['yes'] });
    expect(w.fails()).toEqual([]);
    const texts = w.db.texts();
    const at = (start: string) => texts.findIndex((t) => t.startsWith(start));
    expect(at('begin')).toBeLessThan(at('update app.profiles set role'));
    expect(at('commit')).toBeGreaterThan(at('delete from app.customers'));
    expect(w.text()).toContain('Reception');
  });

  test('inactive passes when the account is still switched off', async () => {
    const w = await go('inactive', { google });
    expect(w.fails()).toEqual([]);
    expect(w.text()).toContain('still switched off');
    expect(w.account()?.is_active).toBe(false);
    expect(w.text()).toContain('inactive message');
  });

  test('inactive fails when it was switched on', async () => {
    const w = await go('inactive', { google: (now) => linked(now, { is_active: true }) });
    expect(w.fails()).toEqual([expect.stringContaining('still switched off')]);
  });

  test.each([
    ['same user id', { id: 'u2' }],
    ['role is unchanged', { role: 'admin' }],
    ['name is unchanged', { name: 'Google Given Name' }],
    ['customer records', { customers: 2 }],
  ])('"%s" fails for good', async (label, changes) => {
    for (const name of ['customer', 'staff']) {
      const w = await go(name, { google: (now) => linked(now, changes), again: [''] });
      expect(w.fails().join()).toContain(label);
      expect(w.asked('type done')).toBe(0);
      expect(w.code).toBe(1);
    }
  });

  test('without a Google identity, says to check the address and offers another look', async () => {
    const w = await go('customer', {
      google: (now, attempt) => (attempt < 3 ? now : linked(now)),
      again: [''],
    });
    expect(w.fails()).toEqual([expect.stringContaining('check the address first')]);
    expect(w.code).toBe(0);
  });

  test.each([
    ['customer', (a: Account) => (a.verified = false)],
    ['customer', (a: Account) => (a.customers = 0)],
    ['staff', (a: Account) => (a.verified = false)],
    ['inactive', (a: Account) => (a.has_profile = false)],
    ['inactive', (a: Account) => (a.verified = false)],
  ])('%s that was not prepared as planned asks for no sign-in', async (name, made) => {
    const w = await go(name, { made });
    expect(w.fails()[0]).toContain('prepared');
    expect(signedInAsked(w)).toBe(0);
    expect(w.asked('Type yes to delete')).toBe(1);
    expect(w.code).toBe(1);
  });
});

describe('new (G-5)', () => {
  const made = () => account({ created_at: LATER });

  test('passes for a customer account that Google made, marks it and can delete it', async () => {
    const w = await go('new', { google: made, remove: ['yes'] });
    expect(w.fails()).toEqual([]);
    expect(w.code).toBe(0);
    expect(w.calls).toEqual(['mark', 'deleteUser']);
    expect(w.text()).toContain('CHECK BY EYE');
  });

  test.each([
    ['verified', { verified: false }],
    ['role is customer', { role: 'admin' }],
    ['one customer record', { customers: 0 }],
    ['Google name', { google_name: false }],
    ['phone is empty', { phone_empty: false }],
    ['no stored password', { has_password: true }],
    ['Google is the only', { providers: ['email', 'google'] }],
    ['no confirmation email', { never_mailed: false }],
  ])('"%s" fails for good', async (label, changes) => {
    const w = await go('new', {
      google: () => account({ created_at: LATER, ...changes }),
      again: [''],
    });
    expect(w.fails().join()).toContain(label);
    expect(w.asked('type done')).toBe(0);
    expect(w.code).toBe(1);
  });

  test('an account that is already there is checked without another sign-in', async () => {
    const w = await go('new', { existing: account() });
    expect(w.fails()).toEqual([]);
    expect(signedInAsked(w)).toBe(0);
    expect(w.asked('Type yes to delete')).toBe(1);
  });

  test('an earlier account that is not Google-only is never offered for deletion', async () => {
    const w = await go('new', {
      existing: account({ providers: ['email', 'google'], has_password: true }),
      remove: ['yes'],
    });
    expect(w.code).toBe(1);
    expect(w.asked('Type yes to delete')).toBe(0);
    expect(w.calls).toEqual([]);
  });
});

describe('reverse (item 9c)', () => {
  const before = () => account({ sessions: [{ id: 's1', method: 'oauth' }] });

  test.each([
    { data: { session: null }, error: null },
    { data: { session: null }, error: { code: 'user_already_exists', status: 422 } },
  ])('passes when the sign-up gains nothing: %j', async (answer) => {
    const w = await go('reverse', { existing: before(), signUp: () => answer });
    expect(w.fails()).toEqual([]);
    expect(w.code).toBe(0);
    expect(w.calls).toEqual(['signUp', 'signIn']);
    expect(w.text()).toContain('CHECK BY EYE');
  });

  /** The sign-up that changes the account as it is answered. */
  const changing = (changes: Partial<Account>) => {
    const w = world({ existing: before(), again: ['', ''] });
    const real = w.deps.publicClient;
    w.deps.publicClient = () => {
      const client = real();
      return {
        ...client,
        signUp: async (input: Parameters<typeof client.signUp>[0]) => {
          const result = await client.signUp(input);
          Object.assign(w.account()!, changes);
          return result;
        },
      } as typeof client;
    };
    return w;
  };

  test.each([
    ['no stored password', { has_password: true }],
    ['Google is still the only', { providers: ['email', 'google'] }],
    ['same user id', { id: 'u2' }],
    ['identities are unchanged', { identity_emails: 'other' }],
    ['no new session', { sessions: [{ id: 's2', method: 'password' }] }],
    ['no one-time token', { tokens: [`recovery_token:${HASH}`] }],
    ['no pending link', { recovery_token: HASH }],
    ['no pending link', { email_change: 'x@y.z' }],
  ])('"%s" fails for good', async (label, changes) => {
    const w = changing(changes);
    expect(await run(['reverse'], w.deps)).toBe(1);
    expect(w.fails().join()).toContain(label);
    expect(w.asked('type done')).toBe(0);
  });

  test.each([
    ['made no session', { signUp: () => ({ data: { session: {} }, error: null }) }],
    ['P2 is refused', { signIn: () => ({ data: { session: {} }, error: null }) }],
  ])('fails on "%s"', async (label, options) => {
    const w = await go('reverse', { existing: before(), ...options });
    expect(w.fails().join()).toContain(label);
  });

  test('a sign-up that was not judged is not proven, with its short code', async () => {
    const w = await go('reverse', {
      existing: before(),
      signUp: () => ({ data: {}, error: { code: 'captcha_failed', message: EMAIL } }),
    });
    expect(w.fails()[0]).toMatch(/not proven.*error captcha_failed/);
    expect(w.code).toBe(1);
    expect(w.shown()).not.toContain(EMAIL);
  });

  test.each([
    ['there is none', undefined],
    ['it has a password', account({ has_password: true })],
    ['it has an email sign-in', account({ providers: ['email', 'google'] })],
    ['it is staff', account({ role: 'admin' })],
  ])('refuses when %s, without trying or deleting', async (_name, existing) => {
    const w = await go('reverse', { existing, remove: ['yes'] });
    expect(w.code).toBe(1);
    expect(w.fails()).toHaveLength(1);
    expect(w.calls).toEqual([]);
    expect(w.asked('Type yes to delete')).toBe(0);
  });
});

describe('clean-up', () => {
  const google = (now: Now) => linked(now);

  test('deleting needs a typed yes, and the question says what is deleted', async () => {
    for (const answer of ['', 'y', 'no']) {
      const w = await go('customer', { google, remove: [answer] });
      expect(w.account()).toBeDefined();
      expect(w.calls).not.toContain('deleteUser');
      expect(w.code).toBe(0);
      const question = w.questions.find((q) => q.includes('Type yes to delete'))!;
      for (const part of ['casa-test', 'sign-in', 'profile', 'customer record']) {
        expect(question).toContain(part);
      }
    }
  });

  test('records go first, then the profile, then the sign-in', async () => {
    const w = await go('customer', { google, remove: ['yes'] });
    expect(w.wrote().slice(-3)).toEqual([
      'delete from app.therapists where user_id = $1',
      'delete from app.customers where user_id = $1',
      'delete from app.profiles where id = $1',
    ]);
    expect(w.calls.at(-1)).toBe('deleteUser');
  });

  test.each(['stranger', 'customer', 'stranger-signup'])(
    '%s: a creation whose answer was lost is still offered for deletion',
    async (name) => {
      const w = await go(name, { lostCreate: true, remove: ['yes'] });
      expect(w.fails()[0]).toContain('status 0');
      expect(w.account()).toBeUndefined();
      expect(w.code).toBe(1);
    },
  );

  test('a creation that fails leaves nothing to delete', async () => {
    const w = await go('customer', {
      createError: { code: 'unexpected_failure', message: `${EMAIL} sb_secret_text` },
    });
    expect(w.code).toBe(1);
    expect(w.fails()[0]).toContain('error unexpected_failure');
    expect(w.shown()).not.toContain(EMAIL);
    expect(w.shown()).not.toContain('sb_');
    expect(w.asked('Type yes to delete')).toBe(0);
  });

  test('a connection that stays down says the account may still be there', async () => {
    const w = await go('customer', { google, dbFails: (_call, now) => !!now });
    expect(w.text()).toContain(MAY_REMAIN);
    expect(w.code).toBe(1);
    expect(w.shown()).not.toContain(EMAIL);
  });

  test('a dropped clean-up can be tried again', async () => {
    let dropped = false;
    const w = world({ google, remove: ['yes'], again: [''] });
    const withDb = w.deps.withDb;
    w.deps.withDb = async (work) => {
      if (w.asked('once more') && w.text().includes('CHECK BY EYE') && !dropped) {
        dropped = true;
        throw Object.assign(new Error('x'), { status: 0 });
      }
      return withDb(work);
    };
    await run(['customer'], w.deps);
    expect(dropped).toBe(true);
    expect(w.account()).toBeUndefined();
  });

  test.each([
    ['Continue with Google', 1],
    ['Type yes to delete', 0],
  ])('Ctrl+C at "%s" still reaches the clean-up', async (at, code) => {
    const w = await go('customer', { google, ctrlC: at, remove: ['yes'], again: [''] });
    expect(w.account()).toBeUndefined();
    expect(w.code).toBe(code);
  });

  test('Ctrl+C again at the clean-up warns', async () => {
    const w = await go('staff', { google, ctrlC: 'Type yes to delete', ctrlCTimes: 9 });
    expect(w.text()).toContain(MAY_REMAIN);
    expect(w.account()?.role).toBe('customer');
    expect(w.code).toBe(1);
  });

  test('a kept staff account is made a customer again', async () => {
    const w = await go('staff', { google });
    expect(w.account()).toMatchObject({ role: 'customer', customers: 1 });
    expect(w.code).toBe(0);
  });

  test('a kept staff account that cannot be changed is a clear warning', async () => {
    let kept = false;
    const w = world({ google });
    const ask = w.deps.ask;
    w.deps.ask = async (question) => {
      if (question.includes('Type yes to delete')) kept = true;
      return ask(question);
    };
    const withDb = w.deps.withDb;
    w.deps.withDb = async (work) => {
      if (kept) throw Object.assign(new Error('x'), { status: 0 });
      return withDb(work);
    };
    expect(await run(['staff'], w.deps)).toBe(1);
    expect(w.text()).toContain('WARNING: a staff account');
    expect(w.text()).toContain(MAY_REMAIN);
  });

  test('a failed deletion can be tried again in the same run', async () => {
    const w = await go('customer', { google, remove: ['yes', 'yes'], deleteErrors: [{ status: 0 }] });
    expect(w.fails()).toEqual([expect.stringContaining('status 0')]);
    expect(w.account()).toBeUndefined();
    expect(w.code).toBe(0);
  });

  test('a deletion that is given up fails the run and says so', async () => {
    const w = await go('customer', { google, remove: ['yes', ''], deleteErrors: [{ status: 500 }] });
    expect(w.text()).toContain(MAY_REMAIN);
    expect(w.code).toBe(1);
  });

  test.each([
    ['a marked account', account({ marked: true, name: 'Any Name' })],
    ['a sign-in with no profile', account({ has_profile: false, name: null, role: null })],
  ])('remove takes %s', async (_name, existing) => {
    const w = await go('remove', { existing, remove: ['yes'] });
    expect(w.code).toBe(0);
    expect(w.account()).toBeUndefined();
  });

  test.each([
    ['there is none', undefined],
    ['there is no mark', account()],
    ['only the name looks like a trial', account({ name: 'Google Trial Stranger' })],
    ['the trial name is verified', account({ trial_name: true, providers: ['email'] })],
    ['the trial name has Google', account({ trial_name: true, verified: false })],
    [
      'it is unverified with another name',
      account({ verified: false, providers: ['email'] }),
    ],
  ])('remove refuses when %s', async (_name, existing) => {
    const w = await go('remove', { existing, remove: ['yes'] });
    expect(w.code).toBe(1);
    expect(w.asked('Type yes to delete')).toBe(0);
    expect(w.calls).toEqual([]);
  });

  test('remove takes an unmarked, unverified stranger left by a lost mark', async () => {
    const existing = account({ verified: false, providers: ['email'], trial_name: true });
    const w = await go('remove', { existing, remove: ['yes'] });
    expect(w.asked('Type yes to delete')).toBe(1);
    expect(w.code).toBe(0);
    expect(w.account()).toBeUndefined();
    const read = w.db.statements.find((statement) => statement.text.includes('as trial_name'));
    expect(read?.values).toEqual([EMAIL, 'Google Trial Stranger']);
  });

  test('a demotion with no profile left claims nothing', async () => {
    const w = await go('staff', { google, made: (a) => (a.has_profile = false) });
    expect(w.text()).not.toContain('not staff');
  });

  test('a second Ctrl+C while a call hangs says the account may be there and exits 1', () => {
    const printed: string[] = [];
    const exits: number[] = [];
    const keys = interrupts(
      (line) => printed.push(line),
      (code) => exits.push(code),
    );
    keys.press();
    expect([printed, exits]).toEqual([[], []]);
    // The first one is answered at the next question, and only once.
    expect(keys.take()).toBe(true);
    expect(keys.take()).toBe(false);
    keys.press();
    keys.press();
    expect(printed).toEqual([MAY_REMAIN + '.']);
    expect(exits).toEqual([1]);
  });

  test('a kept staff account left from before is made a customer by remove', async () => {
    const w = await go('remove', {
      existing: account({ marked: true, role: 'receptionist', customers: 0 }),
    });
    expect(w.account()?.role).toBe('customer');
  });
});

describe('secrets', () => {
  test('a database error never shows its text', async () => {
    const w = world();
    w.deps.withDb = async () => {
      throw new Error(`Key (email)=(${EMAIL})`);
    };
    expect(await run(['customer'], w.deps)).toBe(1);
    expect(w.shown()).not.toContain('@gmail');
  });

  test.each(['stranger', 'stranger-signup', 'customer', 'staff', 'inactive', 'new', 'reverse'])(
    '%s prints and asks no email, password, token or user id',
    async (name) => {
      const w = await go(name, {
        existing: name === 'reverse' ? account() : undefined,
        google: name === 'new' ? () => account({ created_at: LATER }) : (now) => claimed(now),
        remove: ['yes'],
      });
      expect(w.shown()).not.toContain(EMAIL);
      expect(w.shown()).not.toContain('user-id-1');
      expect(w.shown()).not.toContain(HASH);
      for (const password of w.passwords) expect(w.shown()).not.toContain(password);
      for (const statement of w.db.statements) expect(statement.text).not.toContain(EMAIL);
    },
  );
});
