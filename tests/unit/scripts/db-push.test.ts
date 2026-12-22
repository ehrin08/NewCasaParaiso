import { describe, expect, test } from 'vitest';
import { cliEnvironment, dbPush, showsCasaTestTarget, type Cli } from '../../../scripts/db-push.ts';
import { CASA_TEST_REF as REF, Refused } from '../../../scripts/lib/guard.ts';
import { databaseUrl, goodEnv, PASSWORD, SUPABASE_URL } from './values.ts';

const target = `Target: project casa-test (${REF}) (not the linked project)\n`;

describe('the Target line', () => {
  test.each([
    ['ref only', `Target: project ${REF}\n`],
    ['name and ref', target],
    ['windows line ends and colour', `Connecting...\r\n\u001b[1mTarget: project ${REF}\u001b[0m\r\n`],
  ])('accepts %s', (_name, output) => {
    expect(showsCasaTestTarget(output)).toBe(true);
  });

  test.each([
    ['no output', ''],
    ['no Target line', `Would push to ${REF}\n`],
    ['another project', 'Target: project abcdefghijklmnopqrst\n'],
    ['the ref inside a longer one', `Target: project x${REF}\n`],
    ['a local database', `Target: local stack (127.0.0.1:54322)\nref ${REF}\n`],
    ['a second, different target', `${target}Target: project abcdefghijklmnopqrst\n`],
  ])('refuses %s', (_name, output) => {
    expect(showsCasaTestTarget(output)).toBe(false);
  });
});

test('the CLI environment loses everything that could change the login, target or TLS', () => {
  const cleaned = cliEnvironment({
    PATH: 'p',
    USERPROFILE: 'u',
    SUPABASE_ACCESS_TOKEN: 'kept',
    SUPABASE_HOME: 'kept',
    PGHOST: 'x',
    PgSslMode: 'disable',
    PGSSLROOTCERT: 'x',
    SUPABASE_DB_PASSWORD: 'x',
    SUPABASE_PROFILE: 'x',
    supabase_yes: '1',
    SUPABASE_CA_SKIP_VERIFY: '1',
    SUPABASE_CLI_BINARY_OVERRIDE: 'x',
    SUPABASE_SECRET_KEY: 'x',
    SUPABASE_URL,
    DATABASE_URL: databaseUrl(),
    TEST_ACCOUNT_PASSWORD: 'x',
    NODE_TLS_REJECT_UNAUTHORIZED: '0',
    SSL_CERT_FILE: 'x',
    SSL_CERT_DIR: 'x',
    DO_NOT_TRACK: '0',
  });
  expect(cleaned).toEqual({
    PATH: 'p',
    USERPROFILE: 'u',
    SUPABASE_ACCESS_TOKEN: 'kept',
    SUPABASE_HOME: 'kept',
    DO_NOT_TRACK: '1',
  });
});

function fakeCli(results: { status: number | null; output: string }[]) {
  const calls: { args: string[]; env: Record<string, string | undefined>; capture: boolean }[] = [];
  const cli: Cli = (args, env, capture) => {
    calls.push({ args, env, capture });
    return results[calls.length - 1] ?? { status: 0, output: '' };
  };
  return { cli, calls };
}

function run(results: { status: number | null; output: string }[], env = goodEnv()) {
  const { cli, calls } = fakeCli(results);
  let printed = '';
  const status = dbPush(env, cli, (text) => (printed += text));
  return { status, calls, printed };
}

describe('dbPush', () => {
  test('dry run first, then the push the person confirms', () => {
    const { status, calls, printed } = run([{ status: 0, output: target }]);
    expect(status).toBe(0);
    expect(calls.map((call) => call.args)).toEqual([
      ['db', 'push', `--remote=${REF}`, '--dry-run'],
      ['db', 'push', `--remote=${REF}`],
    ]);
    expect(calls.map((call) => call.capture)).toEqual([true, false]);
    expect(calls.every((call) => call.env.DO_NOT_TRACK === '1')).toBe(true);
    expect(printed).toContain(target);
    expect(JSON.stringify(calls)).not.toContain(PASSWORD);
  });

  test.each([
    ['fails', { status: 2, output: target }],
    ['is killed', { status: null, output: target }],
    ['shows another target', { status: 0, output: 'Target: project abcdefghijklmnopqrst\n' }],
    ['shows no target', { status: 0, output: 'ok' }],
  ])('stops when the dry run %s', (_name, result) => {
    const { status, calls, printed } = run([result]);
    expect(status).not.toBe(0);
    expect(calls).toHaveLength(1);
    expect(printed).toContain('Nothing was changed');
  });

  test('passes on a failed or declined push', () => {
    expect(run([{ status: 0, output: target }, { status: 3, output: '' }]).status).toBe(3);
  });

  test('never starts the CLI for another project', () => {
    const { cli, calls } = fakeCli([]);
    const env = { ...goodEnv(), SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co' };
    expect(() => dbPush(env, cli, () => {})).toThrow(Refused);
    expect(calls).toHaveLength(0);
  });
});
