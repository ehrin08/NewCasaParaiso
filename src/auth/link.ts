// The token in an email link sits after the "#", which is never sent to a server.

export type LinkKind = 'confirm' | 'reset';

export interface LinkWindow {
  location: { pathname: string; search: string; hash: string };
  history: { state: unknown; replaceState(data: unknown, unused: string, url: string): void };
}

const FORMATS: Record<LinkKind, { name: string; pattern: RegExp }> = {
  // The emailed code is digits only; its length is a dashboard setting.
  confirm: { name: 'token', pattern: /^\d{6,10}$/ },
  reset: { name: 'token_hash', pattern: /^[A-Za-z0-9_-]+$/ },
};

/**
 * Reads the token and removes it from the address bar at once. Returns null when the
 * link is missing parts or broken. It works once, so call it once per page:
 * `useState(() => readLinkToken(window, 'reset'))`.
 */
export function readLinkToken(win: LinkWindow, kind: LinkKind): string | null {
  const { pathname, search, hash } = win.location;
  if (!hash) return null;
  const token = new URLSearchParams(hash.slice(1)).get(FORMATS[kind].name);
  win.history.replaceState(win.history.state, '', pathname + search);
  return token && FORMATS[kind].pattern.test(token) ? token : null;
}

/**
 * Reads a link opened later in the same tab: only the part after "#" changes, so the
 * page does not reload. Returns a function that stops watching.
 */
export function watchLinkToken(
  win: LinkWindow & Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  kind: LinkKind,
  onLink: (token: string | null) => void,
): () => void {
  const changed = () => {
    if (win.location.hash) onLink(readLinkToken(win, kind));
  };
  win.addEventListener('hashchange', changed);
  return () => win.removeEventListener('hashchange', changed);
}
