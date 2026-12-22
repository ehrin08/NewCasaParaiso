// A stand-in for Supabase: it replaces fetch, so no test touches the network.
import { vi } from 'vitest';
import app from '../../worker/index.ts';

export const SUPABASE_URL = 'https://example-ref.supabase.co';
export const PUBLISHABLE_KEY = 'sb_publishable_made-up';
export const ENV = { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY };
export const TOKEN = 'made.up.token';

export interface Call {
  url: string;
  init: RequestInit;
  headers: Headers;
}

export function standIn(answer: (call: Call) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (url: string | URL, init: RequestInit = {}) => {
    const call = { url: String(url), init, headers: new Headers(init.headers) };
    calls.push(call);
    return answer(call);
  });
  return calls;
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function get(path: string, token: string | null = TOKEN, env: object = ENV) {
  const headers: Record<string, string> = token === null ? {} : { Authorization: `Bearer ${token}` };
  return app.request(path, { headers }, env);
}
