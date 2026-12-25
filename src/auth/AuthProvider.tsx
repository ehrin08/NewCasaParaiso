// Gives the screens the auth state, the actions and the API client. The logic is in
// the plain modules; this only connects it to React and the browser.

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { attachBrowserEvents } from './browser.ts';
import { type LinkKind, readLinkToken, watchLinkToken } from './link.ts';
import { type AuthServices, createAuthServices } from './services.ts';

const AuthContext = createContext<AuthServices | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [services] = useState(() =>
    createAuthServices(import.meta.env, {
      storage: window.localStorage,
      tabStorage: window.sessionStorage,
      fetch: (input, init) => window.fetch(input, init),
      now: () => Date.now(),
    }),
  );

  // The services have read it by now. Left in storage, a later page load would use it.
  useEffect(() => services.google.removeStoredStay(), [services]);

  useEffect(() => {
    const stop = services.session.start();
    const detach = attachBrowserEvents(services.session, window, document);
    return () => {
      detach();
      stop();
    };
  }, [services]);

  return <AuthContext value={services}>{children}</AuthContext>;
}

export function useAuth() {
  const services = useContext(AuthContext);
  if (!services) throw new Error('useAuth needs an AuthProvider around it.');
  const state = useSyncExternalStore(services.session.subscribe, services.session.getState);
  return {
    state,
    actions: services.actions,
    /** For what must follow the session before the screen is drawn again. */
    session: services.session,
    api: services.api,
    turnstileSiteKey: services.turnstileSiteKey,
    /** Call `google.start(window)` and `google.finish(window)`. */
    google: services.google,
    /** Whether to show "Continue with Google". */
    googleSignIn: services.googleSignIn,
    /** Call on every page change. Clicks, keys, touches and scrolls are already counted. */
    recordActivity: services.session.recordActivity,
    /** Call when a notice has been shown and the person moves on. */
    dismissNotice: services.session.dismissNotice,
  };
}

/**
 * The token from an email link, read once and removed from the address bar. `visit`
 * goes up when another link is opened in this tab, so that the screen can start afresh.
 */
export function useLinkToken(kind: LinkKind): { token: string | null; visit: number } {
  // StrictMode runs this twice and keeps the first result, which has the token.
  const [link, setLink] = useState(() => ({ token: readLinkToken(window, kind), visit: 0 }));
  useEffect(
    () => watchLinkToken(window, kind, (token) => setLink(({ visit }) => ({ token, visit: visit + 1 }))),
    [kind],
  );
  return link;
}
