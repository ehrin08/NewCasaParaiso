// Looks for secrets before they are committed (--staged) or shipped (tracked files and dist).
// Prints file names only. Rules: docs/decisions/0003-foundation-and-sign-in-design.md, section 10.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseEnv } from 'node:util';

const LOCAL_SECRETS = '.env.casa-test.local';

// Each needs a full-length value, so short examples in documents pass.
const SECRET_KEY = /sb_secret_[A-Za-z0-9_-]{20,}/;
const ACCESS_TOKEN = /sbp_[A-Za-z0-9_]{20,}/;
const GOOGLE_CLIENT_SECRET = /GOCSPX-[A-Za-z0-9_-]{20,}/;
const PUBLISHABLE_KEY = /sb_publishable_[A-Za-z0-9_-]{20,}/;
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{20,}/g;
const ADDRESS_WITH_PASSWORD =
  /postgres(?:ql)?:\/\/[^\s"'`:/@]*:([^\s"'`]+)@[A-Za-z0-9.\-[\]]+/g;
const PASSWORD_PARAMETER = /postgres(?:ql)?:\/\/[^\s"'`]*[?&]password=[^\s"'`&]+/;
/** What documents and code write where a password goes. */
const PLACEHOLDER = /^(\[[^\]]*\]|<[^>]*>|\{[^}]*\}|\$\{[^}]*\}|\$[A-Z_]+|\.\.\.|\*+)$/;

interface Rules {
  exact: string[];
  publishable: boolean;
}

function isServiceRole(payload: string): boolean {
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role === 'service_role';
  } catch {
    return false;
  }
}

function textHasSecret(text: string, { exact, publishable }: Rules): boolean {
  return (
    exact.some((value) => text.includes(value)) ||
    SECRET_KEY.test(text) ||
    ACCESS_TOKEN.test(text) ||
    GOOGLE_CLIENT_SECRET.test(text) ||
    (publishable && PUBLISHABLE_KEY.test(text)) ||
    PASSWORD_PARAMETER.test(text) ||
    [...text.matchAll(ADDRESS_WITH_PASSWORD)].some((match) => !PLACEHOLDER.test(match[1])) ||
    [...text.matchAll(JWT)].some((match) => isServiceRole(match[1]))
  );
}

function hasSecret(content: Buffer, rules: Rules): boolean {
  const text = content.toString('utf8');
  if (textHasSecret(text, rules)) return true;
  // Windows PowerShell writes UTF-16, which reads as text with a zero byte between letters.
  return content.includes(0) && textHasSecret(text.replaceAll('\0', ''), rules);
}

function readIfThere(path: string): Buffer | undefined {
  try {
    return readFileSync(path);
  } catch (error) {
    // Deleted, or a submodule folder. Anything else must not pass unchecked.
    if (['ENOENT', 'EISDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return;
    throw new Error('A file could not be read, so nothing was checked.');
  }
}

/** The real values on this computer, so a copy is found whatever it looks like. */
function localValues(root: string): string[] {
  const file = readIfThere(join(root, LOCAL_SECRETS));
  if (!file) return [];
  const utf16 = file[0] === 0xff && file[1] === 0xfe;
  const env = parseEnv(file.toString(utf16 ? 'utf16le' : 'utf8').replace(/^\uFEFF/, ''));

  const values = [env.SUPABASE_SECRET_KEY, env.DATABASE_URL, env.TEST_ACCOUNT_PASSWORD];
  const password = /^[a-z]+:\/\/[^:/@]*:(.*)@[^@]*$/i.exec(env.DATABASE_URL ?? '')?.[1];
  if (password) {
    let decoded = password;
    try {
      decoded = decodeURIComponent(password);
    } catch {
      // Not encoded after all. The text as written is already listed.
    }
    values.push(password, decoded, encodeURIComponent(decoded));
  }
  return values.filter((value): value is string => Boolean(value));
}

function git(root: string, ...args: string[]): Buffer {
  return execFileSync('git', args, { cwd: root, stdio: 'pipe', maxBuffer: 256 * 1024 * 1024 });
}

function nulSeparated(output: Buffer): string[] {
  return output.toString('utf8').split('\0').filter(Boolean);
}

/** The content that the next commit would hold, not the working copy. */
function* stagedFiles(root: string): Generator<[string, Buffer]> {
  const fields = nulSeparated(
    git(root, 'diff', '--cached', '--raw', '-z', '--no-abbrev', '--no-renames', '--diff-filter=d'),
  );
  // Pairs of ":oldmode newmode oldsha newsha status" and the path.
  for (let i = 0; i < fields.length; i += 2) {
    const [, mode, , sha] = fields[i].split(' ');
    if (mode === '160000') continue; // a submodule holds no content here
    yield [fields[i + 1], git(root, 'cat-file', 'blob', sha)];
  }
}

function* trackedFiles(root: string): Generator<[string, Buffer]> {
  for (const name of nulSeparated(git(root, 'ls-files', '-z'))) {
    const content = readIfThere(join(root, name));
    if (content) yield [name, content];
  }
}

function* builtFiles(root: string): Generator<[string, Buffer]> {
  let entries;
  try {
    entries = readdirSync(join(root, 'dist'), { recursive: true, withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw new Error('dist could not be read, so nothing was checked.');
  }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const content = readIfThere(path);
    if (content) yield [relative(root, path).replaceAll('\\', '/'), content];
  }
}

function findings(root: string, staged: boolean): string[] {
  const exact = localValues(root);
  const found = new Set<string>();
  const scan = (files: Iterable<[string, Buffer]>, publishable: boolean) => {
    for (const [name, content] of files) {
      const rules = { exact, publishable };
      const inName = textHasSecret(name, rules);
      if (inName || hasSecret(content, rules)) {
        // A name that holds a secret is not printed either.
        found.add(inName ? '(a file whose name holds a secret)' : name);
      }
    }
  };

  if (staged) {
    scan(stagedFiles(root), true);
  } else {
    scan(trackedFiles(root), true);
    // The built browser files carry the publishable key on purpose.
    scan(builtFiles(root), false);
  }
  return [...found];
}

export function run(
  args: string[],
  directory: string,
  print: (line: string) => void,
  printError: (line: string) => void,
): number {
  if (args.length > 1 || (args.length === 1 && args[0] !== '--staged')) {
    printError('Usage: check-no-secrets.ts [--staged]');
    return 1;
  }
  let found: string[];
  try {
    const root = git(directory, 'rev-parse', '--show-toplevel').toString('utf8').trim();
    found = findings(root, args[0] === '--staged');
  } catch {
    // Errors can quote what was read, so none of it is shown.
    printError('The secret check could not run. Is this a Git repository with readable files?');
    return 1;
  }
  if (found.length === 0) {
    print('No secrets found.');
    return 0;
  }
  printError('Possible secrets in:');
  for (const name of found) printError(`  ${name}`);
  return 1;
}

if (import.meta.main) {
  process.exitCode = run(process.argv.slice(2), process.cwd(), console.log, console.error);
}
