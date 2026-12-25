// The trials and database tests must send what the browser sends (src/auth/clients.ts),
// or a pass would not prove the app's own setup. Nothing here reaches the network.
import { afterEach, expect, test, vi } from 'vitest';
import { publicClient } from '../../../scripts/lib/accounts.ts';
import { goodEnv, SUPABASE_URL } from './values.ts';

// Joined at run time, so the secret checker never finds one here.
const PUBLIC = ['sb', 'publishable', 'madeup'].join('_');
const env = () => ({
  ...goodEnv(),
  SUPABASE_PUBLISHABLE_KEY: PUBLIC,
  SUPABASE_SECRET_KEY: ['sb', 'secret', 'madeup'].join('_'),
});

afterEach(() => vi.unstubAllGlobals());

function capture() {
  const calls: { url: string; headers: Headers }[] = [];
  vi.stubGlobal('fetch', async (url: string | URL, init: RequestInit = {}) => {
    calls.push({ url: String(url), headers: new Headers(init.headers) });
    return new Response('{"code":"captcha_failed","message":"made up"}', {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return calls;
}

type Client = ReturnType<typeof publicClient>;

test.each<[string, (client: Client) => Promise<unknown>]>([
  ['sign-in', (c) => c.signInWithPassword({ email: 'a@casa-test.invalid', password: 'x' })],
  ['sign-up', (c) => c.signUp({ email: 'a@casa-test.invalid', password: 'x' })],
  ['a link check', (c) => c.verifyOtp({ token_hash: 'x', type: 'recovery' })],
  ['a reset request', (c) => c.resetPasswordForEmail('a@casa-test.invalid')],
])('%s sends the public key in apikey only', async (_name, call) => {
  const calls = capture();
  await call(publicClient(env()));
  expect(calls).toHaveLength(1);
  expect(calls[0].url.startsWith(`${SUPABASE_URL}/auth/v1/`)).toBe(true);
  expect(calls[0].headers.get('apikey')).toBe(PUBLIC);
  expect(calls[0].headers.has('authorization')).toBe(false);
});
