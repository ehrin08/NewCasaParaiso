// npm run db:push: applies the migrations to casa-test, and nowhere else.
// Design: docs/decisions/0003-foundation-and-sign-in-design.md, section 10.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { assertCasaTest, CASA_TEST_REF, Refused, type Env } from './lib/guard.ts';

/** Runs the CLI. With `capture`, returns what it printed; otherwise the person sees it live. */
export type Cli = (
  args: string[],
  env: Env,
  capture: boolean,
) => { status: number | null; output: string };

// The login token and where it is kept. Every other SUPABASE_ setting is removed: some choose
// another project or account, skip the certificate check or answer the confirmation.
const KEPT = new Set(['SUPABASE_ACCESS_TOKEN', 'SUPABASE_HOME']);
const REMOVED = new Set([
  'DATABASE_URL',
  'TEST_ACCOUNT_PASSWORD',
  'NODE_TLS_REJECT_UNAUTHORIZED',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
]);

export function cliEnvironment(env: Env): Env {
  const kept = Object.entries(env).filter(([key]) => {
    // Windows ignores the case of these names.
    const name = key.toUpperCase();
    if (KEPT.has(name)) return true;
    return !name.startsWith('PG') && !name.startsWith('SUPABASE_') && !REMOVED.has(name);
  });
  return { ...Object.fromEntries(kept), DO_NOT_TRACK: '1' };
}

/** True when the CLI named a target, and every target it named is casa-test. */
export function showsCasaTestTarget(output: string): boolean {
  const targets = stripVTControlCharacters(output)
    .split(/\r?\n/)
    .filter((line) => line.startsWith('Target:'));
  const ref = new RegExp(`(?<![A-Za-z0-9])${CASA_TEST_REF}(?![A-Za-z0-9])`);
  return targets.length > 0 && targets.every((line) => ref.test(line));
}

export function dbPush(env: Env, cli: Cli, print: (text: string) => void): number {
  assertCasaTest(env);
  const clean = cliEnvironment(env);
  const push = ['db', 'push', `--remote=${CASA_TEST_REF}`];

  const dryRun = cli([...push, '--dry-run'], clean, true);
  print(dryRun.output);
  if (dryRun.status !== 0) {
    print('\nStopped: the dry run failed. Nothing was changed.\n');
    return dryRun.status || 1;
  }
  if (!showsCasaTestTarget(dryRun.output)) {
    print('\nStopped: the dry run did not show casa-test as its target. Nothing was changed.\n');
    return 1;
  }
  // No --yes: the CLI shows the target again and asks the person.
  return cli(push, clean, false).status ?? 1;
}

/** Starts the installed CLI with Node, without a shell. */
function installedCli(): Cli {
  const require = createRequire(import.meta.url);
  const manifest = require.resolve('supabase/package.json');
  const script = join(dirname(manifest), require(manifest).bin.supabase);
  const root = fileURLToPath(new URL('..', import.meta.url));

  return (args, env, capture) => {
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd: root,
      env,
      shell: false,
      stdio: capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
      encoding: 'utf8',
    });
    if (result.error) throw new Error('The Supabase CLI could not be run. Run npm install.');
    return { status: result.status, output: capture ? `${result.stdout}${result.stderr}` : '' };
  };
}

if (import.meta.main) {
  try {
    assertCasaTest();
    process.exitCode = dbPush(process.env, installedCli(), (text) => process.stdout.write(text));
  } catch (error) {
    console.error(error instanceof Refused ? error.message : (error as Error).message);
    process.exitCode = 1;
  }
}
