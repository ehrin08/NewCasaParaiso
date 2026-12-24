import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { run } from '../../../scripts/check-no-secrets.ts';
import { databaseUrl } from './values.ts';

// Every test here starts Git several times, which can pass 5 seconds on a busy PC.
vi.setConfig({ testTimeout: 30_000 });

const join_ = (...pieces: string[]) => pieces.join('');
const tail = 'Ab3dEf6hIj9lMn2pQr5tUv8xYz1'.repeat(2);
const jwt = (role: string) =>
  [{ alg: 'HS256' }, { iss: 'supabase', role }]
    .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
    .concat(tail)
    .join('.');

const secretKey = join_('sb_', 'secret_', tail.slice(0, 31));
const publishableKey = join_('sb_', 'publishable_', tail.slice(0, 31));
const accessToken = join_('sbp', '_', '0123456789abcdef'.repeat(3).slice(0, 40));
const googleSecret = join_('GOC', 'SPX-', tail.slice(0, 28));
const serviceRole = jwt('service_role');
const dbPassword = join_('Zq', '%40', 'made-up-pw');
const address = databaseUrl({ password: dbPassword, host: 'db.example.test' });
const testPassword = join_('made-up-test-account-', 'password-0123456789');

const kinds: [string, string][] = [
  ['a secret key', secretKey],
  ['an access token', accessToken],
  ['a Google client secret', googleSecret],
  ['a service_role token', serviceRole],
  ['a database address with a password', address],
  ['a password in the address query', join_('postgres', '://db.example.test/x?', 'password=', 'hunter2hunter2')],
  ['a password holding an @', databaseUrl({ password: join_('p@', 'ssw0rd') })],
];

let root: string;
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
function write(name: string, content: string | Buffer) {
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), content);
}
function stage(name: string, content: string | Buffer) {
  write(name, content);
  git('add', '--force', '--', name);
}
function check(...args: string[]) {
  let output = '';
  const collect = (line: string) => void (output += `${line}\n`);
  const status = run(args, root, collect, collect);
  return { status, output };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'casa-secrets-'));
  git('init', '--quiet');
  // A folder above the temp folder may be a repository of its own.
  vi.stubEnv('GIT_CEILING_DIRECTORIES', dirname(realpathSync.native(root)));
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

describe.each([
  ['staged', ['--staged']],
  ['full', []],
])('%s mode', (_mode, args) => {
  test.each(kinds)('finds %s and prints only the file name', (_name, secret) => {
    stage('src/clean.ts', 'export const ok = 1;\n');
    stage('src/leak.ts', `const value = "${secret}";\n`);
    const { status, output } = check(...args);
    expect(status).toBe(1);
    expect(output).toContain('src/leak.ts');
    expect(output).not.toContain('clean.ts');
    expect(output).not.toContain(secret);
    expect(output).not.toContain('const value');
  });

  test('finds a publishable key in a Git file', () => {
    stage('config.ts', publishableKey);
    expect(check(...args).output).toContain('config.ts');
  });

  test('passes clean files, placeholders, short examples and anon tokens', () => {
    stage(
      'docs/notes.md',
      [
        join_('sb_', 'secret_...'),
        join_('sb_', 'publishable_...'),
        'sbp_...',
        join_('GOC', 'SPX-...'),
        jwt('anon'),
        databaseUrl({ password: '[YOUR-PASSWORD]' }),
        databaseUrl({ password: '<password>' }),
        databaseUrl({ password: '${password}' }),
        'postgres://base',
      ].join('\n'),
    );
    expect(check(...args)).toEqual({ status: 0, output: 'No secrets found.\n' });
  });

  test('reads a UTF-16 file', () => {
    stage('out.txt', Buffer.from(`﻿${secretKey}`, 'utf16le'));
    expect(check(...args).status).toBe(1);
  });

  test('does not print a secret that is part of a file name', () => {
    stage(`${secretKey}.txt`, secretKey);
    const { status, output } = check(...args);
    expect(status).toBe(1);
    expect(output).not.toContain(secretKey);
  });

  describe('the values in .env.casa-test.local', () => {
    const fileAddress = databaseUrl({ password: dbPassword });
    beforeEach(() => {
      write(
        '.env.casa-test.local',
        [
          '# made up',
          `SUPABASE_SECRET_KEY=plain-made-up-secret-value`,
          `DATABASE_URL="${fileAddress}"`,
          `TEST_ACCOUNT_PASSWORD=${testPassword}`,
        ].join('\r\n'),
      );
    });

    test.each([
      ['the secret key', 'plain-made-up-secret-value'],
      ['the address', fileAddress],
      ['the encoded password', dbPassword],
      ['the decoded password', decodeURIComponent(dbPassword)],
      ['the test password', testPassword],
    ])('finds %s', (_name, value) => {
      stage('leak.txt', `x ${value} y`);
      const { status, output } = check(...args);
      expect(status).toBe(1);
      expect(output).toContain('leak.txt');
      expect(output).not.toContain(value);
    });

    test('the local file itself is not a finding', () => {
      stage('ok.txt', 'nothing');
      expect(check(...args).status).toBe(0);
    });
  });
});

test('staged mode reads what is staged, not the working copy', () => {
  stage('a.txt', secretKey);
  write('a.txt', 'cleaned but not staged again');
  expect(check('--staged').status).toBe(1);

  stage('a.txt', 'clean');
  write('a.txt', secretKey);
  write('untracked.txt', secretKey);
  expect(check('--staged').status).toBe(0);
});

test('staged mode checks a renamed and changed file', () => {
  stage('old.txt', 'line\n'.repeat(50));
  git('-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '--quiet', '-m', 'x');
  git('mv', 'old.txt', 'new.txt');
  stage('new.txt', `${'line\n'.repeat(50)}${secretKey}\n`);
  expect(check('--staged').output).toContain('new.txt');
});

test('full mode reads dist, where only a publishable key is expected', () => {
  write('dist/client/app.js', publishableKey);
  write('dist/worker/.dev.vars', `SUPABASE_PUBLISHABLE_KEY=${publishableKey}`);
  expect(check().status).toBe(0);
  write('dist/client/assets/leak.js', secretKey);
  const { status, output } = check();
  expect(status).toBe(1);
  expect(output).toContain('dist/client/assets/leak.js');
  expect(check('--staged').status).toBe(0);
});

test('a tracked file that was deleted is skipped', () => {
  stage('gone.txt', 'x');
  rmSync(join(root, 'gone.txt'));
  expect(check().status).toBe(0);
});

test('fails, rather than passing, on an unknown option or outside a Git repository', () => {
  expect(check('--stagd').status).toBe(1);
  rmSync(join(root, '.git'), { recursive: true, force: true });
  expect(check().status).toBe(1);
  expect(check('--staged').status).toBe(1);
});

test('Node runs the script as it is', () => {
  stage('leak.txt', secretKey);
  const script = fileURLToPath(new URL('../../../scripts/check-no-secrets.ts', import.meta.url));
  const result = spawnSync(process.execPath, [script, '--staged'], { cwd: root, encoding: 'utf8' });
  expect(result.status).toBe(1);
  expect(result.stdout + result.stderr).toContain('leak.txt');
  expect(result.stdout + result.stderr).not.toContain(secretKey);
});
