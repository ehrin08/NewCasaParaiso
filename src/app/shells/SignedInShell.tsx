import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { NavLink } from 'react-router';
import type { Home, MeResponse } from '../../../shared/api.ts';
import { HOMES, ROLE_HOME } from '../../../shared/roles.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { Button } from '../components/Button.tsx';
import { SkipLink } from '../components/SkipLink.tsx';
import { HOME_PAGES, isStaff, ROLE_LABELS } from '../roles.ts';
import { BUSINESS_NAME } from '../text.ts';

const wide = () => window.matchMedia('(min-width: 768px)');
function watchWidth(changed: () => void) {
  const query = wide();
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
}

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
  const oneRow = useSyncExternalStore(watchWidth, () => wide().matches);
  const ownHome: Home = person ? ROLE_HOME[person.role] : (home ?? 'appointments');
  const staff = person ? isStaff(person.role) : HOME_PAGES[ownHome].staff;

  const menu = (
    <nav aria-label="Main">
      <NavLink to={HOMES[ownHome].path}>{HOME_PAGES[ownHome].navLabel}</NavLink>
    </nav>
  );

  return (
    <div className={staff ? 'app staff' : 'app'}>
      <SkipLink />
      <header className="bar">
        <span className="business">{BUSINESS_NAME}</span>
        {oneRow && menu}
        {person && <Person person={person} />}
        {!oneRow && menu}
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
