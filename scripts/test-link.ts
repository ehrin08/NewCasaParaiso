// npm run test:link: opens a confirm or reset page for a casa-test account in the browser,
// without sending email and without printing the link. Design 0003, section 5.
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { adminClient, randomPassword } from './lib/accounts.ts';
import { connect, connectionConfig } from './lib/db.ts';
import { assertCasaTest } from './lib/guard.ts';
import { Failed, reason } from './lib/safe.ts';

/** `npm run dev` (design 0003, section 1). */
const SITE = 'http://localhost:5173';

export type LinkKind = 'confirm' | 'reset';

export function linkFor(
  kind: LinkKind,
  properties: { email_otp?: string; hashed_token?: string },
): string {
  const token = kind === 'confirm' ? properties.email_otp : properties.hashed_token;
  // Checked, so it cannot change the address it is put into.
  if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) throw new Failed('Supabase gave no usable token.');
  return kind === 'confirm'
    ? `${SITE}/confirm-email#token=${token}`
    : `${SITE}/reset-password#token_hash=${token}`;
}

/** The command that opens an address, run without a shell. */
export function opener(platform: NodeJS.Platform, url: string): [string, string[]] {
  if (platform === 'win32') return ['rundll32', ['url.dll,FileProtocolHandler', url]];
  return [platform === 'darwin' ? 'open' : 'xdg-open', [url]];
}

async function ask(question: string): Promise<string> {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await prompt.question(question)).trim();
  } finally {
    prompt.close();
  }
}

/** Whether the account exists and is verified; undefined if it does not exist. */
async function verified(email: string): Promise<boolean | undefined> {
  const db = await connect();
  try {
    const { rows } = await db.query(
      'select email_confirmed_at is not null as verified from auth.users where lower(email) = lower($1)',
      [email],
    );
    return rows[0]?.verified as boolean | undefined;
  } finally {
    await db.end();
  }
}

async function main() {
  assertCasaTest();
  const admin = adminClient();
  connectionConfig();

  const kind = await ask('Which link, "confirm" or "reset"? ');
  if (kind !== 'confirm' && kind !== 'reset') throw new Failed('Type "confirm" or "reset".');
  const email = await ask('Email of the casa-test account: ');

  const state = await verified(email);
  // A sign-up link for an unknown address would make a new account, so it is refused.
  if (state === undefined) throw new Failed('There is no account with that email.');
  if (kind === 'confirm' && state) throw new Failed('That account is already verified.');

  const { data, error } = await admin.auth.admin.generateLink(
    kind === 'confirm'
      ? // The password is required by the call and does not replace the account's own.
        { type: 'signup', email, password: randomPassword() }
      : { type: 'recovery', email },
  );
  if (error) throw error;

  const [command, args] = opener(process.platform, linkFor(kind, data.properties));
  const opened = spawnSync(command, args, { stdio: 'ignore', shell: false });
  if (opened.error) throw new Failed('The browser could not be opened.');
  console.log(`The ${kind} page was opened in the browser. Keep "npm run dev" running.`);
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(`No page was opened: ${reason(error)}`);
    process.exitCode = 1;
  }
}
