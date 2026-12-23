// The content of an error page, without its shell and without needing the router or
// the server, so that the crash page can use it too.

import { useState } from 'react';
import { Button } from './components/Button.tsx';
import { ButtonAnchor } from './components/ButtonAnchor.tsx';
import { PageHeading } from './components/PageHeading.tsx';
import { ReferenceCode } from './components/ReferenceCode.tsx';
import { type ErrorAction, errorContent, type ErrorStatus } from './error-pages.ts';
import { useTitle } from './useTitle.ts';

export function ErrorScreen({
  status,
  reference,
  signedIn = false,
  noProfile,
  onSignOut,
}: {
  status: ErrorStatus;
  reference: string;
  signedIn?: boolean;
  noProfile?: boolean;
  onSignOut?: () => void;
}) {
  const page = errorContent({ status, reference, signedIn, noProfile });
  const [busy, setBusy] = useState(false);
  useTitle(page.title);

  function action(name: ErrorAction, index: number) {
    const variant = index === 0 ? 'primary' : 'secondary';
    if (name === 'sign_in') {
      return (
        <ButtonAnchor key={name} href="/sign-in" variant={variant}>
          Sign in
        </ButtonAnchor>
      );
    }
    if (name === 'home') {
      // "/" goes on to the person's own home.
      return (
        <ButtonAnchor key={name} href="/" variant={variant}>
          Go to my home page
        </ButtonAnchor>
      );
    }
    const retry = name === 'retry';
    return (
      <Button
        key={name}
        variant={variant}
        pending={busy}
        pendingLabel={retry ? 'Trying again...' : 'Signing out...'}
        onClick={() => {
          setBusy(true);
          if (retry) window.location.reload();
          else onSignOut?.();
        }}
      >
        {retry ? 'Try again' : 'Sign out'}
      </Button>
    );
  }

  return (
    <div className="error-page">
      <p className="error-number">Error {status}</p>
      <PageHeading>{page.heading}</PageHeading>
      <p className="lead">{page.help}</p>
      <div className="actions">{page.actions.map(action)}</div>
      <ReferenceCode code={reference} />
    </div>
  );
}
