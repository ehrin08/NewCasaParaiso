import { type ReactNode, useState } from 'react';
import type { Home, MeResponse } from '../../../shared/api.ts';
import { HOMES, ROLE_HOME } from '../../../shared/roles.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { Button } from '../components/Button.tsx';
import { SkipLink } from '../components/SkipLink.tsx';
import { HOME_PAGES, isStaff, menuLinks, ROLE_LABELS } from '../roles.ts';
import { BUSINESS_NAME } from '../text.ts';
import { useMediaQuery } from '../useMediaQuery.ts';
import { MainMenu } from './MainMenu.tsx';

function Person({ person }: { person: MeResponse }) {
  const { actions } = useAuth();
  const [leaving, setLeaving] = useState(false);

  function signOut() {
    setLeaving(true);
    void actions.signOut();
  }

  return (
    <div className="who">
      <div>
        <b>{person.name}</b>
        <span>{ROLE_LABELS[person.role]}</span>
      </div>
      <Button
        variant="secondary"
        small
        pending={leaving}
        pendingLabel="Signing out..."
        onClick={signOut}
      >
        Sign out
      </Button>
    </div>
  );
}

/**
 * The shell of the home pages, and of 403 and 404 for signed-in people (screen spec 3.2).
 * Without `person` (no answer from the server yet) no name, role or "Sign out" shows.
 */
export function SignedInShell({
  person,
  home,
  children,
}: {
  person?: MeResponse;
  /** The home being opened, used until the server has said who this is. */
  home?: Home;
  children: ReactNode;
}) {
  // The order in the page matches the order on screen at both widths, for Tab.
  const oneRow = useMediaQuery('(min-width: 768px)');
  const ownHome: Home = person ? ROLE_HOME[person.role] : (home ?? 'appointments');
  const staff = person ? isStaff(person.role) : HOME_PAGES[ownHome].staff;

  const links = menuLinks(ownHome, person?.role);
  const menu = <MainMenu links={links} home={HOMES[ownHome].path} oneRow={oneRow} />;
  // Three or more links come after the person, on a row of their own.
  const beside = oneRow && links.length < 3;

  return (
    <div className={staff ? 'app staff' : 'app'}>
      <SkipLink />
      <header className="bar">
        <span className="business">{BUSINESS_NAME}</span>
        {beside && menu}
        {person && <Person person={person} />}
        {!beside && menu}
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
