// Who is signed in, the inactivity sign-out, and keeping all tabs in step
// (decision 0003, section 4). The clock, storage and client are passed in.

import type { AuthSession, MainAuth, SessionResult } from './clients.ts';
import { errorParts, isNetworkError } from './errors.ts';
import { isExpired, shouldWrite } from './idle.ts';

export const SESSION_KEY = 'casa.auth';
export const ACTIVITY_KEY = 'casa.lastActivity';
/** Written and removed at once: it only carries the reason to the other tabs. */
export const REASON_KEY = 'casa.signOutReason';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Why the person was signed out, for the notice on Sign in. */
export type Notice = 'inactivity' | 'inactive' | 'ended';

export type AuthState =
  | { status: 'loading' }
  | { status: 'signed_in' }
  /** `checkEmail` is set when the app must show "Check your email" for that address. */
  | { status: 'signed_out'; notice: Notice | null; checkEmail: string | null };

export type TokenResult =
  | { kind: 'token'; token: string; email: string }
  /** Nobody is signed in. */
  | { kind: 'none' }
  | { kind: 'signed_out'; reason: Notice }
  | { kind: 'unavailable' }
  | { kind: 'rate_limited' };

export interface SessionController {
  getState(): AuthState;
  subscribe(listener: () => void): () => void;
  /** Runs the start-up check. Returns a function that stops listening to the client. */
  start(): () => void;
  check(): Promise<'none' | 'active' | 'expired'>;
  /** For a click, key, touch, scroll or page change. */
  recordActivity(): Promise<void>;
  /** For the 15 second timer and for coming back to the tab. */
  tick(): Promise<void>;
  getToken(): Promise<TokenResult>;
  refresh(): Promise<TokenResult>;
  /** Gives a temporary session to the main client. Resolves to its error, or null. */
  handOver(session: AuthSession): Promise<unknown>;
  signOut(): Promise<void>;
  /** Signs out because of a server answer. */
  end(notice: Notice | null, checkEmail?: string | null): Promise<void>;
  onStorage(key: string | null, newValue: string | null): void;
  dismissNotice(): void;
}

const isNotice = (value: unknown): value is Notice =>
  value === 'inactivity' || value === 'inactive' || value === 'ended';

export function createSessionController(deps: {
  auth: MainAuth;
  storage: KeyValueStorage;
  now: () => number;
}): SessionController {
  const { auth, storage, now } = deps;
  const listeners = new Set<() => void>();
  let state: AuthState = { status: 'loading' };
  /** A reason heard from another tab before this one saw the session go. */
  let heardNotice: Notice | null = null;
  let ending: Promise<void> | null = null;

  const hasSession = () => storage.getItem(SESSION_KEY) !== null;

  function setState(next: AuthState) {
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    for (const listener of listeners) listener();
  }

  function setSignedIn() {
    heardNotice = null;
    setState({ status: 'signed_in' });
  }

  function setSignedOut(notice: Notice | null, checkEmail: string | null = null) {
    setState({ status: 'signed_out', notice, checkEmail });
  }

  /** Brings the state in line with what is stored. */
  function sync() {
    if (ending) return;
    if (hasSession()) setSignedIn();
    else if (state.status !== 'signed_out') setSignedOut(heardNotice);
  }

  async function removeSession() {
    try {
      const { error } = await auth.signOut({ scope: 'local' });
      if (error) storage.removeItem(SESSION_KEY);
    } catch {
      storage.removeItem(SESSION_KEY);
    }
  }

  function end(notice: Notice | null, checkEmail: string | null = null): Promise<void> {
    setSignedOut(notice, checkEmail);
    if (ending) return ending;
    // Even with nothing stored: the library removes a refused session itself.
    if (notice) {
      storage.setItem(REASON_KEY, notice);
      storage.removeItem(REASON_KEY);
    }
    if (!hasSession()) return Promise.resolve();
    ending = removeSession().finally(() => {
      ending = null;
    });
    return ending;
  }

  async function check(): Promise<'none' | 'active' | 'expired'> {
    if (ending) await ending;
    if (!hasSession()) {
      sync();
      return 'none';
    }
    // Read just before acting, so an idle tab cannot sign out an active one.
    if (isExpired(now(), storage.getItem(ACTIVITY_KEY))) {
      await end('inactivity');
      return 'expired';
    }
    sync();
    return 'active';
  }

  /** The idle check, then one call to the library that may refresh the token. */
  async function token(ask: () => Promise<SessionResult>): Promise<TokenResult> {
    const status = await check();
    if (status === 'expired') return { kind: 'signed_out', reason: 'inactivity' };
    if (status === 'none') return { kind: 'none' };

    const { data, error } = await ask();
    if (data.session && !error) {
      return {
        kind: 'token',
        token: data.session.access_token,
        email: data.session.user.email ?? '',
      };
    }
    const { name, status: httpStatus } = errorParts(error);
    // Another tab changed the session while this one was refreshing it.
    if (name === 'AuthRefreshDiscardedError') return token(() => auth.getSession());
    if (name === 'AuthRetryableFetchError' || isNetworkError(error)) return { kind: 'unavailable' };
    if (httpStatus === 429) return { kind: 'rate_limited' };
    const reason = heardNotice ?? 'ended';
    await end(reason);
    return { kind: 'signed_out', reason };
  }

  const getToken = () => token(() => auth.getSession());

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      const hadSession = hasSession();
      // Before subscribing: subscribing makes the library load, and maybe refresh, the session.
      void check();
      const { data } = auth.onAuthStateChange((event) => {
        // If that first load found the stored session refused, say that it ended.
        if (event === 'INITIAL_SESSION' && hadSession && !hasSession() && !ending) {
          void end(state.status === 'signed_out' && state.notice ? state.notice : 'ended');
        } else {
          sync();
        }
      });
      return () => data.subscription.unsubscribe();
    },
    check,
    async recordActivity() {
      if (ending) return;
      if (!hasSession()) return sync();
      const stored = storage.getItem(ACTIVITY_KEY);
      // Check before recording, or the first click after sleep would revive the session.
      if (isExpired(now(), stored)) await check();
      else if (shouldWrite(now(), stored)) storage.setItem(ACTIVITY_KEY, String(now()));
    },
    async tick() {
      await getToken();
    },
    getToken,
    refresh: () => token(() => auth.refreshSession()),
    async handOver(session) {
      if (ending) await ending;
      // The time first: otherwise the idle check could see a session without one.
      storage.setItem(ACTIVITY_KEY, String(now()));
      const { error } = await auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      if (error) return error;
      setSignedIn();
      return null;
    },
    signOut: () => end(null),
    end,
    onStorage(key, newValue) {
      if (key === REASON_KEY) {
        if (!isNotice(newValue)) return;
        heardNotice = newValue;
        if (state.status === 'signed_out') setSignedOut(newValue, state.checkEmail);
      } else if (key === SESSION_KEY || key === null) {
        sync();
      }
    },
    dismissNotice() {
      heardNotice = null;
      if (state.status === 'signed_out') setSignedOut(null);
    },
  };
}
