// The shared test accounts' password, for the accounts script and the tests.
import type { Env } from './guard.ts';

/** At least 32 characters, and at most the 72 bytes Supabase accepts. Never printed. */
export function testAccountPassword(env: Env = process.env): string {
  const password = env.TEST_ACCOUNT_PASSWORD ?? '';
  if ([...password].length < 32 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('TEST_ACCOUNT_PASSWORD must be set: at least 32 characters, at most 72 bytes.');
  }
  return password;
}
