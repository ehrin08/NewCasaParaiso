// What each kind of address shows for the current session (screen spec sections 3.5 and 6).
// The role is not decided here: the server's answer does that.

import type { AuthState } from '../auth/session.ts';

export type Access =
  /** Business name and loading pill only. */
  | 'loading'
  | 'allow'
  /** The 401 page. */
  | 'unauthenticated'
  | 'go_sign_in'
  | 'go_check_email'
  | 'go_home';

export function rootAccess(state: AuthState): Access {
  if (state.status === 'loading') return 'loading';
  if (state.status === 'signed_in') return 'go_home';
  return state.checkEmail ? 'go_check_email' : 'go_sign_in';
}

/**
 * A link screen sends a person it refused to a signed-out screen with this history
 * state: the screen then shows even beside another person's session.
 */
export const STAY = { stay: true } as const;
export const asksToStay = (historyState: unknown) =>
  (historyState as { stay?: unknown } | null)?.stay === true;

/**
 * The same flag after Back from Google's page loaded the screen again. Only Back: a
 * typed address or a reload goes home as usual.
 */
export const flagAfterBack = (beside: string | null, navigationType: string | undefined) =>
  beside !== null && navigationType === 'back_forward' ? { beside } : null;

export function guestAccess(state: AuthState, stays = false): Access {
  if (state.status === 'loading') return 'loading';
  if (state.status === 'signed_in') return stays ? 'allow' : 'go_home';
  return state.checkEmail ? 'go_check_email' : 'allow';
}

/**
 * For home addresses and the other addresses that show protected content.
 * `wasSignedIn`: this screen was showing for a signed-in person, so they have just signed out.
 */
export function homeAccess(state: AuthState, wasSignedIn: boolean): Access {
  if (state.status === 'loading') return 'loading';
  if (state.status === 'signed_in') return 'allow';
  if (state.checkEmail) return 'go_check_email';
  return state.notice || wasSignedIn ? 'go_sign_in' : 'unauthenticated';
}
