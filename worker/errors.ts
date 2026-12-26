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
  // Only from requests that write: design 0004, section 6.
  bad_request: { status: 400, message: 'We could not read that request.' },
  invalid: { status: 422, message: 'Check the marked fields.' },
  name_taken: { status: 409, message: 'This name is already used.' },
  stale: {
    status: 409,
    message: 'Someone else changed this item. Reload it and check before saving again.',
  },
  length_missing: { status: 409, message: 'Set the length before switching this on.' },
  addon_in_use: { status: 409, message: 'This add-on is included in a package.' },
  addon_unavailable: { status: 409, message: 'An included add-on is not available.' },
  // Opening hours: design 0005, section 7.
  out_of_date: {
    status: 409,
    message: 'This change is no longer as shown. Reload and check.',
  },
  hours_overlap: {
    status: 409,
    message: 'Special hours are already set on some of these dates. End or remove those first.',
  },
  already_added: {
    status: 409,
    message: 'This change was already added, before you edited it.',
  },
} as const satisfies Record<ErrorCode, { status: number; message: string }>;

export const ROUTES = {
  health: '/api/health',
  me: '/api/me',
  home: '/api/home/:home',
  catalogue: '/api/admin/catalogue',
  services: '/api/admin/services',
  service: '/api/admin/services/:id',
  serviceActive: '/api/admin/services/:id/active',
  addons: '/api/admin/addons',
  addon: '/api/admin/addons/:id',
  addonActive: '/api/admin/addons/:id/active',
  hours: '/api/admin/hours',
  hoursDays: '/api/admin/hours/days',
  hoursPartClosure: '/api/admin/hours/part-closure',
  hoursUsual: '/api/admin/hours/usual',
  hoursChanges: '/api/admin/hours/changes',
  hoursEnd: '/api/admin/hours/changes/:id/end',
  hoursRemove: '/api/admin/hours/changes/:id/remove',
} as const;

// Capital letters and digits without look-alikes (no 0, O, 1, I). 32 of them,
// so a random byte maps to them evenly.
const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length]).join('');
}

export function errorResponse(
  c: Context,
  code: ErrorCode,
  extra?: Pick<ApiError['error'], 'fields' | 'names'>,
) {
  const { status, message } = ERRORS[code];
  const reference = newReference();
  // Only a known route pattern is logged, never the address: it can carry personal data.
  const matched = routePath(c);
  const route = Object.values<string>(ROUTES).includes(matched) ? matched : 'unknown';
  console.log(
    JSON.stringify({ reference, time: new Date().toISOString(), route, status, code }),
  );
  const body: ApiError = { error: { code, message, reference, ...extra } };
  return c.json(body, status, { 'X-Reference-Code': reference });
}
