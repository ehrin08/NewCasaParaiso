// Calls the database's `api` functions with the public key and, if there is one, the
// person's own token. Supabase's text never leaves this file: only an error code does.
import type { ErrorCode } from '../shared/api.ts';
import { parseSupabaseOrigin } from '../shared/security-headers.ts';

export interface Bindings {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
}

// Why the opening hours functions refuse a date or a range: design 0005, sections 4 and 7.
const DATE_REFUSALS = ['past_date', 'first_too_far', 'last_too_far', 'wrong_range'] as const;

interface Refusal {
  code: ErrorCode;
  names?: string[];
  reason?: (typeof DATE_REFUSALS)[number];
}

/**
 * `names` come only with the two refusals that are about particular items, `reason` only
 * with an `invalid` from a date.
 */
export type ApiResult = { ok: true; data: unknown } | ({ ok: false } & Refusal);

export type ApiFunction =
  | 'health'
  | 'get_me'
  | 'get_home'
  | 'get_admin_catalogue'
  | 'save_service'
  | 'save_addon'
  | 'set_service_active'
  | 'set_addon_active'
  | 'get_opening_hours'
  | 'get_opening_days'
  | 'check_part_closure'
  | 'save_usual_hours'
  | 'add_hour_rule'
  | 'end_hour_rule'
  | 'remove_hour_rule';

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
  name: ApiFunction,
  args: Record<string, unknown> = {},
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
  return { ok: false, ...refusal(status, data) };
}

const REFUSALS = ['account_inactive', 'email_unverified', 'no_profile'] as const;

// Why a save was refused: design 0004, section 6, and 0005, section 7. The named ones carry
// names in `hint`.
const SAVE_REFUSALS = [
  'name_taken',
  'stale',
  'length_missing',
  'out_of_date',
  'hours_overlap',
  'already_added',
] as const;
const NAMED_REFUSALS = ['addon_in_use', 'addon_unavailable'] as const;

/** A JSON list of texts, or null. */
function readNames(hint: unknown): string[] | null {
  if (typeof hint !== 'string') return null;
  let names: unknown;
  try {
    names = JSON.parse(hint);
  } catch {
    return null;
  }
  return Array.isArray(names) && names.every((name) => typeof name === 'string') ? names : null;
}

function refusal(status: number, body: unknown): Refusal {
  const error = (typeof body === 'object' && body !== null ? body : {}) as {
    code?: unknown;
    details?: unknown;
    hint?: unknown;
  };
  // Our own functions' refusals only. Any other 409 means the Worker and the database
  // disagree, which is our fault.
  if (status === 409 && error.code === 'PT409') {
    const reason = SAVE_REFUSALS.find((item) => item === error.details);
    if (reason) return { code: reason };
    const named = NAMED_REFUSALS.find((item) => item === error.details);
    const names = named && readNames(error.hint);
    return named && names ? { code: named, names } : { code: 'internal' };
  }
  // Any other 422 is not from our functions, and falls through to `internal`.
  if (status === 422 && error.code === 'PT422') {
    const reason = DATE_REFUSALS.find((item) => item === error.details);
    if (reason) return { code: 'invalid', reason };
  }
  return { code: errorCode(status, body) };
}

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
  // The wait for the catalogue or the hours lock ran out. Nothing was written.
  if (status === 500 && error.code === '55P03') return 'unavailable';
  // A 500 carrying the database API's error code is a fault in the request's handling.
  // Any other 5xx comes from the gateway in front of it.
  if (status === 500 && typeof error.code === 'string') return 'internal';
  if (status >= 500) return 'unavailable';
  return 'internal';
}
