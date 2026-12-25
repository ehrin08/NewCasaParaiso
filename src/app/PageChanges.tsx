import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../auth/AuthProvider.tsx';
import { forgetOnLeaving, forgetOnSignInOrOut } from './carried.ts';

/** What every page change does, apart from the title and focus of the new screen. */
export function PageChanges() {
  const { pathname, key } = useLocation();
  const { state, recordActivity, dismissNotice, session } = useAuth();
  const asked = state.status === 'signed_out' && state.checkEmail !== null;
  const previous = useRef(pathname);

  useEffect(() => forgetOnSignInOrOut(session), [session]);

  useEffect(() => {
    void recordActivity();
    // A notice shows once: it is gone when the person leaves Sign in.
    if (previous.current === '/sign-in' && pathname !== '/sign-in') dismissNotice();
    // The new screen has read what was carried to it by now.
    forgetOnLeaving(previous.current, pathname);
    previous.current = pathname;
  }, [key, pathname, recordActivity, dismissNotice]);

  // The session's request for Check your email is done once that screen is showing,
  // whether it was made before the screen appeared or while it was there.
  useEffect(() => {
    if (asked && pathname === '/check-email') dismissNotice();
  }, [asked, pathname, dismissNotice]);

  return null;
}
