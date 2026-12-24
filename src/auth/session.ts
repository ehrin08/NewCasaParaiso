// Who is signed in, the inactivity sign-out, and keeping all tabs in step
// (decision 0003, section 4). The clock, storage and client are passed in.

import type { AuthSession, MainAuth, SessionResult, SessionTokens } from './clients.ts';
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
  /** `userId` comes from the stored session, only to notice a change of person. */
  | { status: 'signed_in'; userId?: string }
  /** `checkEmail` is set when the app must show "Check your email" for that address. */
  | { status: 'signed_out'; notice: Notice | null; checkEmail: string | null };

export type TokenResult =
  | { kind: 'token'; token: string; email: string; userId?: string }
  /** Nobody is signed in. */
  | { kind: 'none' }
  | { kind: 'signed_out'; reason: Notice }
  | { kind: 'unavailable' };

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
  /** Whether the stored session is still this person's. Never a question of rights. */
  holds(userId: string | undefined): boolean;
  /** Whether a session is stored that is not this person's. */
  holdsAnother(userId: string | undefined): boolean;
  /** Gives a temporary session to the main client. Resolves to its error, or null. */
  handOver(session: AuthSession): Promise<unknown>;
  signOut(): Promise<void>;
  /** Signs out because of a server answer. */
  end(notice: Notice | null, checkEmail?: string | null): Promise<void>;
  onStorage(key: string | null, newValue: string | null): void;
  dismissNotice(): void;
}

function readTokens(stored: string): SessionTokens | null {
  try {
    const { access_token, refresh_token } = JSON.parse(stored) as Partial<SessionTokens>;
    return access_token && refresh_token ? { access_token, refresh_token } : null;
  } catch {
    return null;
  }
}

/** Undefined for a session that cannot be read. */
function readUserId(stored: string | null): string | undefined {
  try {
    const session = JSON.parse(stored ?? 'null') as { user?: { id?: unknown } } | null;
    return typeof session?.user?.id === 'string' ? session.user.id : undefined;
  } catch {
    return undefined;
  }
}

const isNotice = (value: unknown): value is Notice =>
  value === 'inactivity' || value === 'inactive' || value === 'ended';

export function createSessionController(deps: {
  auth: MainAuth;
  storage: KeyValueStorage;
  now: () => number;
  /** Ends a session on the server. Must not read or write the shared storage. */
  revoke: (tokens: SessionTokens) => Promise<unknown>;
}): SessionController {
  const { auth, storage, now, revoke } = deps;
  const listeners = new Set<() => void>();
  let state: AuthState = { status: 'loading' };
  /** A reason heard from another tab before this one saw the session go. */
  let heardNotice: Notice | null = null;
  /** Counts the stored session being signed out, here or in another tab. */
  let signOuts = 0;

  const hasSession = () => storage.getItem(SESSION_KEY) !== null;

  function setState(next: AuthState) {
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    for (const listener of listeners) listener();
  }

  function setSignedIn() {
    heardNotice = null;
    setState({ status: 'signed_in', userId: readUserId(storage.getItem(SESSION_KEY)) });
  }

  function setSignedOut(notice: Notice | null, checkEmail: string | null = null) {
    setState({ status: 'signed_out', notice, checkEmail });
  }

  /** Brings the state in line with what is stored. */
  function sync() {
    if (!hasSession()) {
      if (state.status !== 'signed_out') setSignedOut(heardNotice);
    } else if (!isExpired(now(), storage.getItem(ACTIVITY_KEY))) {
      // An idle session is left for check() to end, so its notice is not lost.
      setSignedIn();
    }
  }

  /**
   * Signs out. The stored session goes first, at once, so that a reload or another
   * tab cannot pick it up again however slow the network is. The server is told
   * afterwards, away from the shared storage: the library's own signOut refreshes
   * first, and would then remove and revoke whatever another tab had signed in to.
   */
  function end(notice: Notice | null, checkEmail: string | null = null): Promise<void> {
    setSignedOut(notice, checkEmail);
    // Even with nothing stored: the library removes a refused session itself.
    if (notice) {
      storage.setItem(REASON_KEY, notice);
      storage.removeItem(REASON_KEY);
    }
    const stored = storage.getItem(SESSION_KEY);
    if (stored !== null) {
      signOuts++;
      storage.removeItem(SESSION_KEY);
      const tokens = readTokens(stored);
      // Not awaited. Offline, the server session stays until a password reset.
      if (tokens) void revoke(tokens).catch(() => {});
    }
    return Promise.resolve();
  }

  async function check(): Promise<'none' | 'active' | 'expired'> {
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
    const signOutsBefore = signOuts;
    const status = await check();
    if (status === 'expired') return { kind: 'signed_out', reason: 'inactivity' };
    if (status === 'none') return { kind: 'none' };

    const before = storage.getItem(SESSION_KEY);
    const { data, error } = await ask();
    // Signed out while waiting: the answer no longer matters, and must not set a notice.
    if (signOuts !== signOutsBefore && !hasSession()) return { kind: 'none' };
    if (data.session && !error) {
      return {
        kind: 'token',
        token: data.session.access_token,
        email: data.session.user.email ?? '',
        userId: data.session.user.id,
      };
    }
    const { name } = errorParts(error);
    if (name === 'AuthRetryableFetchError' || isNetworkError(error)) return { kind: 'unavailable' };
    // Another tab changed the session meanwhile: the answer was about the old one.
    const after = storage.getItem(SESSION_KEY);
    if (name === 'AuthRefreshDiscardedError' || (after !== null && after !== before)) {
      return token(() => auth.getSession());
    }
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
      const signOutsBefore = signOuts;
      // The idle check comes first. The client refreshes nothing until it is asked or
      // subscribed to, and subscribing does refresh an expired token.
      void check();
      const { data } = auth.onAuthStateChange((event) => {
        // If that first load found the stored session refused, say that it ended.
        // Not if it was signed out meanwhile, which has its own notice or none.
        const refused = hadSession && !hasSession() && signOuts === signOutsBefore;
        if (event === 'INITIAL_SESSION' && refused) {
          void end(state.status === 'signed_out' && state.notice ? state.notice : 'ended');
        } else {
          sync();
        }
      });
      return () => data.subscription.unsubscribe();
    },
    check,
    async recordActivity() {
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
      const replaced = storage.getItem(SESSION_KEY);
      try {
        // The time first: otherwise the idle check could see a session without one.
        storage.setItem(ACTIVITY_KEY, String(now()));
        const { error } = await auth.setSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        });
        if (error) return error;
        // Another person's session has gone from this browser: end it on the server too.
        // Never the same person's: a repeated save may hand over a session already stored.
        const before = readUserId(replaced);
        if (replaced !== null && before && session.user.id && before !== session.user.id) {
          const tokens = readTokens(replaced);
          if (tokens) void revoke(tokens).catch(() => {});
        }
        setSignedIn();
        return null;
      } catch (error) {
        // Storage full or blocked: leave no half-stored session behind.
        // Only the one being handed over: another tab may have stored its own meanwhile.
        const stored = storage.getItem(SESSION_KEY);
        if (stored !== null && readTokens(stored)?.access_token === session.access_token) {
          storage.removeItem(SESSION_KEY);
        }
        sync();
        throw error;
      }
    },
    holds: (userId) => hasSession() && readUserId(storage.getItem(SESSION_KEY)) === userId,
    holdsAnother: (userId) => hasSession() && readUserId(storage.getItem(SESSION_KEY)) !== userId,
    signOut: () => end(null),
    end,
    onStorage(key, newValue) {
      if (key === REASON_KEY) {
        if (!isNotice(newValue)) return;
        heardNotice = newValue;
        if (state.status === 'signed_out') setSignedOut(newValue, state.checkEmail);
      } else if (key === SESSION_KEY || key === null) {
        if (newValue === null) signOuts++;
        sync();
      }
    },
    dismissNotice() {
      heardNotice = null;
      if (state.status === 'signed_out') setSignedOut(null);
    },
  };
}
