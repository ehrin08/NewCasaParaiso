// The words and actions of the error pages (screen spec section 5.8).

import type { ApiResult } from '../auth/api.ts';

export type ErrorStatus = 401 | 403 | 404 | 429 | 500 | 503;

/** The API results that have an error page. */
export type ErrorKind = Exclude<ApiResult<never>['kind'], 'ok' | 'signed_out' | 'email_unverified'>;

export type ErrorAction = 'sign_in' | 'home' | 'retry' | 'sign_out';

const STATUS: Record<ErrorKind, ErrorStatus> = {
  unauthenticated: 401,
  forbidden: 403,
  no_profile: 403,
  not_found: 404,
  rate_limited: 429,
  internal: 500,
  unavailable: 503,
};

export const errorStatus = (kind: ErrorKind): ErrorStatus => STATUS[kind];

const PAGES: Record<ErrorStatus, { title: string; heading: string; help: string }> = {
  401: {
    title: 'Please sign in',
    heading: 'Please sign in.',
    help: 'Sign in to open this page.',
  },
  403: {
    title: 'No access',
    heading: 'You do not have access to this page.',
    help: 'Your account cannot open it.',
  },
  404: { title: 'Not found', heading: 'We could not find that page.', help: 'Check the address.' },
  429: {
    title: 'Too many requests',
    heading: 'Too many requests were sent.',
    help: 'Wait a little, then try again.',
  },
  500: {
    title: 'Something went wrong',
    heading: 'We could not complete that request.',
    help: 'Try again. If it keeps happening, tell the spa the reference code.',
  },
  503: {
    title: 'Not available',
    heading: 'This service is not available right now.',
    help: 'Please try again later.',
  },
};

export function errorContent({
  status,
  reference,
  signedIn,
  noProfile = false,
}: {
  status: ErrorStatus;
  reference: string;
  signedIn: boolean;
  noProfile?: boolean;
}) {
  const page = PAGES[status];
  const wayHome: ErrorAction = signedIn ? 'home' : 'sign_in';
  const actions: Record<ErrorStatus, ErrorAction[]> = {
    401: ['sign_in'],
    // No profile means no home page to go to.
    403: [noProfile ? 'sign_out' : 'home'],
    404: [wayHome],
    429: ['retry', wayHome],
    500: ['retry', wayHome],
    503: ['retry', wayHome],
  };
  // A code made in the browser is not in our records, so asking for it would not help.
  const help =
    status === 500 && reference.startsWith('B-')
      ? 'Try again. If it keeps happening, tell the spa what you were doing.'
      : page.help;
  return { ...page, help, actions: actions[status] };
}
