// Error answers: design 0003, section 3. Messages come from this list only.
import type { Context } from 'hono';
import { routePath } from 'hono/route';
import type { ApiError, ErrorCode } from '../shared/api.ts';

const ERRORS = {
  unauthenticated: { status: 401, message: 'Please sign in.' },
  forbidden: { status: 403, message: 'You do not have access to this page.' },
  account_inactive: {
    status: 403,
    message: 'This account is inactive. Please contact an administrator.',
  },
  email_unverified: { status: 403, message: 'Please confirm your email first.' },
  no_profile: { status: 403, message: 'You do not have access to this page.' },
  not_found: { status: 404, message: 'We could not find that page.' },
  rate_limited: { status: 429, message: 'Too many requests were sent.' },
  internal: { status: 500, message: 'We could not complete that request.' },
  unavailable: { status: 503, message: 'This service is not available right now.' },
} as const satisfies Record<ErrorCode, { status: number; message: string }>;

export const ROUTES = {
  health: '/api/health',
  me: '/api/me',
  home: '/api/home/:home',
} as const;

// Capital letters and digits without look-alikes (no 0, O, 1, I). 32 of them,
// so a random byte maps to them evenly.
const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length]).join('');
}

export function errorResponse(c: Context, code: ErrorCode) {
  const { status, message } = ERRORS[code];
  const reference = newReference();
  // Only a known route pattern is logged, never the address: it can carry personal data.
  const matched = routePath(c);
  const route = Object.values<string>(ROUTES).includes(matched) ? matched : 'unknown';
  console.log(
    JSON.stringify({ reference, time: new Date().toISOString(), route, status, code }),
  );
  const body: ApiError = { error: { code, message, reference } };
  return c.json(body, status, { 'X-Reference-Code': reference });
}
