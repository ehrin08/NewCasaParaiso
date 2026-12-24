// The return from Google (screen spec 5.9, results as design 0003 section 3). There is
// deliberately no timer that gives up: a late answer could then sign someone in behind
// Sign in. Every request ends by itself.

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { STAY } from '../app/access.ts';
import { carryCheckEmail } from '../app/carried.ts';
import { LoadingPill } from '../app/components/LoadingPill.tsx';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { ErrorPage } from '../app/ErrorPage.tsx';
import { SignedOutShell } from '../app/shells/SignedOutShell.tsx';
import { useTitle } from '../app/useTitle.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import type { GoogleFinishResult } from '../auth/google.ts';
import { HOMES } from '../../shared/roles.ts';

const SLOW_MS = 8_000;

export function GoogleCallbackPage() {
  const { google } = useAuth();
  const navigate = useNavigate();
  const run = useRef<Promise<GoogleFinishResult>>(null);
  const [slow, setSlow] = useState(false);
  const [noProfile, setNoProfile] = useState<string | null>(null);
  useTitle('Signing you in');

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let current = true;
    // Once per visit: the first call removes Google's code from the address.
    run.current ??= google.finish(window);
    void run.current.then((result) => {
      if (!current) return;
      // Always in place of this entry, so that Back does not return here.
      const go = (to: string, state?: unknown) => void navigate(to, { replace: true, state });
      if (result.kind === 'signed_in') go(HOMES[result.home].path);
      else if (result.kind === 'already_signed_in') go('/');
      else if (result.kind === 'no_profile') setNoProfile(result.reference);
      else if (result.kind === 'unverified') {
        carryCheckEmail({ email: result.email, from: 'sign_in' });
        go('/check-email', STAY);
      } else go('/sign-in', { ...STAY, google: result });
    });
    return () => {
      current = false;
    };
  }, [google, navigate]);

  if (noProfile) return <ErrorPage kind="no_profile" reference={noProfile} />;

  return (
    <SignedOutShell help={false}>
      <PageHeading>Signing you in</PageHeading>
      <p className="lead" role="status">
        {slow ? 'This is taking longer than usual.' : 'Please wait a moment.'}
      </p>
      <LoadingPill />
    </SignedOutShell>
  );
}
