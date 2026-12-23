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

export function guestAccess(state: AuthState): Access {
  if (state.status === 'loading') return 'loading';
  if (state.status === 'signed_in') return 'go_home';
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
