// Calls the database's `api` functions with the public key and, if there is one, the
// person's own token. Supabase's text never leaves this file: only an error code does.
import type { ErrorCode } from '../shared/api.ts';
import { parseSupabaseOrigin } from '../shared/security-headers.ts';

export interface Bindings {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
}

export type ApiResult = { ok: true; data: unknown } | { ok: false; code: ErrorCode };

const TIME_LIMIT_MS = 5000;

/** The two settings, or null if either is missing or unusable. */
function readSettings(env: Bindings) {
  const origin = parseSupabaseOrigin(env.SUPABASE_URL);
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  // Printable ASCII only, so it is safe in a header. A secret key put here by mistake
  // would give every request full access, so it is refused.
  if (!origin || !key || !/^[!-~]+$/.test(key) || key.startsWith('sb_secret_')) return null;
  return { origin, key };
}

export async function callApiFunction(
  env: Bindings,
  name: 'health' | 'get_me' | 'get_home',
  args: Record<string, string> = {},
  token?: string,
): Promise<ApiResult> {
  const settings = readSettings(env);
  if (!settings) return { ok: false, code: 'internal' };

  const headers: Record<string, string> = {
    apikey: settings.key,
    'Content-Type': 'application/json',
    'Content-Profile': 'api',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  // One limit for the whole exchange, the body included.
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), TIME_LIMIT_MS);
  let status: number;
  let text: string;
  try {
    const response = await fetch(`${settings.origin}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(args),
      // Never carry the key or a token on to another address.
      redirect: 'manual',
      signal: limit.signal,
    });
    status = response.status;
    text = await response.text();
  } catch {
    return { ok: false, code: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = undefined;
  }

  if (status === 200 && data !== undefined) return { ok: true, data };
  return { ok: false, code: errorCode(status, data) };
}

const REFUSALS = ['account_inactive', 'email_unverified', 'no_profile'] as const;

function errorCode(status: number, body: unknown): ErrorCode {
  const error = (typeof body === 'object' && body !== null ? body : {}) as {
    code?: unknown;
    details?: unknown;
  };
  if (status === 401) return 'unauthenticated';
  if (status === 403) {
    const reason = error.code === 'PT403' ? REFUSALS.find((item) => item === error.details) : undefined;
    return reason ?? 'forbidden';
  }
  // Only our own functions' "not found". A missing function is also 404, and is our fault.
  if (status === 404 && error.code === 'PT404') return 'not_found';
  if (status === 429) return 'rate_limited';
  // A 500 carrying the database API's error code is a fault in the request's handling.
  // Any other 5xx comes from the gateway in front of it.
  if (status === 500 && typeof error.code === 'string') return 'internal';
  if (status >= 500) return 'unavailable';
  return 'internal';
}
