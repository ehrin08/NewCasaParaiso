// Pressing "Continue with Google" (screen spec 2.3). The page is left for Google, so
// what matters here is what happens when it is not, or when Back brings it back.

import { useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';
import { useAuth } from '../auth/AuthProvider.tsx';
import type { GuestContext } from './guest-context.ts';

const STILL_HERE_MS = 10_000;

export function useGoogleStart({ onStart, onFail }: { onStart: () => void; onFail: () => void }) {
  const { google, state } = useAuth();
  const { stays } = useOutletContext<GuestContext>();
  const [pending, setPending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Which press is being waited for; 0 when none is. */
  const press = useRef(0);
  const count = useRef(0);

  function settle() {
    press.current = 0;
    clearTimeout(timer.current);
    setPending(false);
  }

  useEffect(() => {
    // Back from Google's page can restore this one as it was left.
    function restored(event: PageTransitionEvent) {
      if (!event.persisted) return;
      press.current = 0;
      clearTimeout(timer.current);
      setPending(false);
      // The page kept what it knew, so nothing is needed from storage.
      google.forgetStay();
    }
    window.addEventListener('pageshow', restored);
    return () => {
      window.removeEventListener('pageshow', restored);
      press.current = 0;
      clearTimeout(timer.current);
    };
  }, [google]);

  async function start() {
    if (press.current) return;
    const mine = ++count.current;
    press.current = mine;
    setPending(true);
    onStart();
    const fail = () => {
      if (press.current !== mine) return;
      settle();
      onFail();
    };
    const beside = stays && state.status === 'signed_in' ? state.userId : undefined;
    const result = await google.start(window, beside);
    if (press.current !== mine) return;
    if (result.kind === 'redirecting') timer.current = setTimeout(fail, STILL_HERE_MS);
    else fail();
  }

  return { pending, start: () => void start() };
}
