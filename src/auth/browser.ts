// Which browser events count as activity, and which only run the idle check
// (decision 0003, section 4).

import type { SessionController } from './session.ts';

const ACTIVITY = ['click', 'keydown', 'touchstart', 'scroll', 'popstate'];
const CHECK_EVERY_MS = 15_000;

/** Returns a function that detaches everything. */
export function attachBrowserEvents(
  session: Pick<SessionController, 'recordActivity' | 'tick' | 'onStorage'>,
  win: EventTarget,
  doc: EventTarget,
): () => void {
  const activity = () => void session.recordActivity();
  const check = () => void session.tick();
  const storage = (event: Event) => {
    const { key, newValue } = event as Event & { key: string | null; newValue: string | null };
    session.onStorage(key, newValue);
  };
  // Capture, so that scrolling inside a box and stopped clicks count too.
  const options = { capture: true, passive: true };

  for (const name of ACTIVITY) win.addEventListener(name, activity, options);
  win.addEventListener('focus', check);
  win.addEventListener('pageshow', check);
  win.addEventListener('storage', storage);
  doc.addEventListener('visibilitychange', check);
  const timer = setInterval(check, CHECK_EVERY_MS);

  return () => {
    for (const name of ACTIVITY) win.removeEventListener(name, activity, options);
    win.removeEventListener('focus', check);
    win.removeEventListener('pageshow', check);
    win.removeEventListener('storage', storage);
    doc.removeEventListener('visibilitychange', check);
    clearInterval(timer);
  };
}
