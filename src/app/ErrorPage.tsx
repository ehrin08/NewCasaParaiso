import { useState } from 'react';
import type { MeResponse } from '../../shared/api.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import { newReference } from '../auth/errors.ts';
import { type ErrorKind, errorStatus } from './error-pages.ts';
import { ErrorScreen } from './ErrorScreen.tsx';
import { PlainShell } from './shells/PlainShell.tsx';
import { SignedInShell } from './shells/SignedInShell.tsx';

/**
 * A whole error page for an API or auth result. 403 and 404 use the signed-in shell
 * when `person` is given. Without a `reference`, one is made in the browser.
 */
export function ErrorPage({
  kind,
  reference,
  person,
}: {
  kind: ErrorKind;
  reference?: string;
  person?: MeResponse;
}) {
  const { state, actions } = useAuth();
  const [made] = useState(newReference);
  const status = errorStatus(kind);
  const inShell = (status === 403 || status === 404) && person;

  const screen = (
    <ErrorScreen
      status={status}
      reference={reference ?? made}
      signedIn={state.status === 'signed_in'}
      noProfile={kind === 'no_profile'}
      // "Sign out" on the no-profile page deliberately leaves nobody signed in here, even if
      // the stored session is someone else's.
      onSignOut={() => void actions.signOut().then(() => window.location.assign('/sign-in'))}
    />
  );
  return inShell ? (
    <SignedInShell person={person}>{screen}</SignedInShell>
  ) : (
    <PlainShell>{screen}</PlainShell>
  );
}
