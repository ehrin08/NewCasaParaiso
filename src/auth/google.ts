// "Continue with Google" (decision 0003, section 3). The page leaves for Google and
// comes back with a one-time code, which works only with the verifier this tab kept.
// Depends on Supabase behaviour not yet tried for real (section 14, items 9 to 12).

import type { GoogleAuth } from './clients.ts';
import type { KeyValueStorage } from './session.ts';
import { errorParts, mapOtherError, newReference } from './errors.ts';
import { caught, discard, type FinishResult, finishSignIn, type FlowDeps } from './finish-sign-in.ts';
import type { LinkWindow } from './link.ts';

/**
 * The user id of the person signed in here, kept in this tab while the page is away at
 * Google from a signed-out screen that stays beside their session. Without it, coming
 * back would show their home. It is never used to decide what anyone may do.
 */
const STAY_KEY = 'casa.stayBeside';

export interface GoogleWindow extends LinkWindow {
  location: LinkWindow['location'] & { origin: string; assign(url: string): void };
  navigator: { onLine: boolean };
}

export interface GoogleDeps extends FlowDeps {
  /** A new client each time. */
  google: () => GoogleAuth;
  enabled: boolean;
  /** This tab only: session storage. */
  tabStorage: KeyValueStorage;
}

export type GoogleStartResult =
  | { kind: 'redirecting' }
  | { kind: 'unavailable' }
  | { kind: 'error'; reference: string };

export type GoogleFinishResult =
  | FinishResult
  /** "Google sign-in could not be completed. Please try again." */
  | { kind: 'failed' }
  /** Nothing was done; the stored session is still good. */
  | { kind: 'already_signed_in' };

export interface GoogleSignIn {
  /**
   * `beside`: the signed-in person's user id, when the screen is staying signed out
   * beside their session.
   */
  start(win: GoogleWindow, beside?: string): Promise<GoogleStartResult>;
  /** Call on /google-callback, in an effect. It always ends by itself: add no timer. */
  finish(win: GoogleWindow): Promise<GoogleFinishResult>;
  /** Whom the screen was staying beside when this page load's predecessor left. */
  stayedBeside(): string | null;
  /** Call once the page has loaded, in an effect: the next load must not see it. */
  removeStoredStay(): void;
  /** The round trip is over. */
  forgetStay(): void;
}

/**
 * Reads what Google sent back and removes it from the address bar. The text of an
 * error is never used: anyone can write such a link.
 */
function readReturn(win: GoogleWindow): string | null {
  const { pathname, search, hash } = win.location;
  const parts = [new URLSearchParams(search), new URLSearchParams(hash.slice(1))];
  win.history.replaceState(win.history.state, '', pathname);
  if (parts.some((part) => part.has('error'))) return null;
  return parts[0]!.get('code') || parts[1]!.get('code') || null;
}

export function createGoogleSignIn(deps: GoogleDeps): GoogleSignIn {
  let finishing: Promise<GoogleFinishResult> | null = null;

  /** Tab storage can be blocked. Then the marker is simply not there. */
  function tab<T>(run: (storage: KeyValueStorage) => T): T | null {
    try {
      return run(deps.tabStorage);
    } catch {
      return null;
    }
  }
  // Only read here: StrictMode makes these services twice.
  let beside = tab((storage) => storage.getItem(STAY_KEY));
  const removeStoredStay = () => void tab((storage) => storage.removeItem(STAY_KEY));
  function forgetStay() {
    beside = null;
    removeStoredStay();
  }

  // A sign-in or sign-out ends it. The first answer of a page load is neither.
  const who = () => {
    const state = deps.session.getState();
    return state.status === 'signed_in' ? `in ${state.userId}` : state.status;
  };
  let before = who();
  deps.session.subscribe(() => {
    const now = who();
    if (now === before) return;
    if (before !== 'loading') forgetStay();
    before = now;
  });

  async function failed(): Promise<GoogleFinishResult> {
    const stored = await deps.session.check();
    // Their session, but the person here was not using it: they go back to Sign in.
    const staying = beside !== null && deps.session.holds(beside);
    return { kind: stored === 'active' && !staying ? 'already_signed_in' : 'failed' };
  }

  async function attempt(win: GoogleWindow): Promise<GoogleFinishResult> {
    // Before any await: the library reads the address too.
    const code = readReturn(win);
    if (!deps.enabled || !code) return failed();

    const auth = deps.google();
    const { data, error } = await caught(auth.exchangeCodeForSession(code));
    if (error || !data.session) {
      const { status } = errorParts(error);
      // Missing verifier, expired, used or wrong code, banned.
      if (status !== undefined && status >= 400 && status < 500 && status !== 429) return failed();
      const problem = mapOtherError(error);
      return problem.kind === 'captcha_failed' ? failed() : problem;
    }

    const result = await finishSignIn(deps, data.session, data.session.user.email ?? '');
    // Never after signed_in: that would end the session just handed over.
    if (result.kind !== 'signed_in') await discard(auth);
    return result;
  }

  return {
    stayedBeside: () => beside,
    removeStoredStay,
    forgetStay,

    async start(win, stayingBeside) {
      forgetStay();
      deps.session.dismissNotice();
      if (!win.navigator.onLine) return { kind: 'unavailable' };
      const problem = () => ({ kind: 'error' as const, reference: newReference() });
      // No button calls this while Google sign-in is off.
      if (!deps.enabled) return problem();
      try {
        const { data, error } = await deps.google().signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${win.location.origin}/google-callback`,
            // Spa computers are shared, so Google always asks which account.
            queryParams: { prompt: 'select_account' },
            skipBrowserRedirect: true,
          },
        });
        if (error || !data.url) return problem();
        if (stayingBeside) tab((storage) => storage.setItem(STAY_KEY, stayingBeside));
        win.location.assign(data.url);
        return { kind: 'redirecting' };
      } catch {
        return problem();
      }
    },

    finish(win) {
      finishing ??= attempt(win)
        // For example storage that is blocked: the page must still get an answer.
        .catch((): GoogleFinishResult => ({ kind: 'error', reference: newReference() }))
        .finally(() => {
          forgetStay();
          finishing = null;
        });
      return finishing;
    },
  };
}
