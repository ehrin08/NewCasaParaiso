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

/** A request with a body. Text is sent as it is; anything else as JSON. */
export function send(
  method: string,
  path: string,
  body: unknown,
  { token = TOKEN, type = 'application/json', env = ENV as object, headers = {} } = {},
) {
  const all: Record<string, string> = { ...headers };
  if (token) all.Authorization = `Bearer ${token}`;
  if (type) all['Content-Type'] = type;
  const sent =
    body === undefined || typeof body === 'string' || body instanceof Uint8Array
      ? body
      : JSON.stringify(body);
  return app.request(path, { method, headers: all, body: sent as BodyInit | undefined }, env);
}
