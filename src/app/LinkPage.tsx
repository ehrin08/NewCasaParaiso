// The frame of the two screens an email link opens (screen spec 5.3 and 5.6). They are
// not guest routes: they show whoever is signed in here, and decide for themselves.

import { Fragment, type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useLinkToken } from '../auth/AuthProvider.tsx';
import type { LinkKind } from '../auth/link.ts';
import { STAY } from './access.ts';
import { FormAlert } from './components/FormAlert.tsx';
import { PageHeading } from './components/PageHeading.tsx';
import { ErrorPage } from './ErrorPage.tsx';
import { SignedOutShell } from './shells/SignedOutShell.tsx';
import { useOnPageHide } from './useOnPageHide.ts';
import { useTitle } from './useTitle.ts';

export interface OpenedLink {
  /** null for a link with missing or broken parts. */
  token: string | null;
  /** Replaces the screen with the 403 page for an account with no profile. */
  showNoProfile: (reference: string) => void;
}

export function LinkPage({
  kind,
  children,
}: {
  kind: LinkKind;
  children: (link: OpenedLink) => ReactNode;
}) {
  const { token, visit } = useLinkToken(kind);
  const [noProfile, setNoProfile] = useState<{ reference: string; visit: number } | null>(null);
  const [left, setLeft] = useState(false);

  // A page kept for Back must not come back with a live form, its token, a held session
  // or a typed password: it is emptied on leaving, and loaded afresh if shown again.
  useOnPageHide(() => setLeft(true));
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', shown);
    return () => window.removeEventListener('pageshow', shown);
  }, []);

  if (noProfile?.visit === visit) {
    return <ErrorPage kind="no_profile" reference={noProfile.reference} />;
  }
  return (
    <SignedOutShell>
      {/* A new link starts afresh, with empty fields. */}
      {!left && (
        <Fragment key={visit}>
          {children({ token, showNoProfile: (reference) => setNoProfile({ reference, visit }) })}
        </Fragment>
      )}
    </SignedOutShell>
  );
}

/** "Link not valid", with the way to get a new one as `children`. */
export function InvalidLink({ children }: { children: ReactNode }) {
  useTitle('Link not valid');
  return (
    <>
      <PageHeading autoFocus={false}>Link not valid</PageHeading>
      <FormAlert tone="error" lines={['This link is no longer valid. Request a new one.']} autoFocus />
      {children}
      <p className="alone">
        <Link to="/sign-in" state={STAY}>
          Sign in
        </Link>
      </p>
    </>
  );
}
