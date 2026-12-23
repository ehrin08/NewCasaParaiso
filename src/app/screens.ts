// Small rules and words that belong to particular screens, kept apart from React.

import type { Home } from '../../shared/api.ts';
import type { TurnstileStatus } from '../auth/turnstile.ts';
import { type AlertContent, problemAlert } from './alerts.ts';
import { ROLE_LABELS } from './roles.ts';
import { formatManilaDate } from './text.ts';

/** The small label and subtitle of a home page, as one line (screen spec 5.7). */
export function homeLine(home: Home, now: Date): string {
  const signedIn = 'You are signed in.';
  // The customer's line has no label, as in the approved preview.
  if (home === 'appointments') return signedIn;
  const date = formatManilaDate(now);
  const label = home === 'therapist' ? `${ROLE_LABELS.therapist} · ${date}` : date;
  return `${label}. ${signedIn}`;
}

/**
 * The alert Sign in shows for a result passed on from /google-callback. The value comes
 * from the history entry, so anything unknown shows nothing.
 */
export function googleAlert(result: unknown): AlertContent | null {
  const { kind, reference } = (result ?? {}) as { kind?: unknown; reference?: unknown };
  if (kind === 'failed') return problemAlert({ kind: 'google_failed' });
  if (kind === 'inactive' || kind === 'rate_limited' || kind === 'unavailable') {
    return problemAlert({ kind });
  }
  if (kind === 'error' && typeof reference === 'string') return problemAlert({ kind, reference });
  return null;
}

/** Supabase returns to the Site URL with `error` when someone took too long at Google. */
export const isGoogleErrorReturn = (search: string) => new URLSearchParams(search).has('error');

export const secondsLeft = (until: number, now: number) =>
  Math.max(0, Math.ceil((until - now) / 1000));

/** The message under the security check after it reports `status` (screen spec 4). */
export function captchaMessage(
  message: string | null,
  status: TurnstileStatus['status'],
): string | null {
  if (status === 'expired' || status === 'failed') {
    return 'The security check expired. Please complete it again.';
  }
  // "ready" follows our own reset, which must not wipe a message just shown.
  return status === 'ready' ? message : null;
}
