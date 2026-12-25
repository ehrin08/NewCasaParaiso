// Which screen an address shows, for the current session (screen spec 3.5 and 6).

import { Fragment, type ReactNode, useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import type { Home } from '../../shared/api.ts';
import { HOMES, ROLE_HOME } from '../../shared/roles.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import { HomePage } from '../pages/HomePage.tsx';
import { asksToStay, flagAfterBack, guestAccess, homeAccess, rootAccess } from './access.ts';
import { carryCheckEmail } from './carried.ts';
import { LoadingPill } from './components/LoadingPill.tsx';
import { ErrorPage } from './ErrorPage.tsx';
import { FirstLoad } from './FirstLoad.tsx';
import type { GuestContext } from './guest-context.ts';
import { HOME_PAGES } from './roles.ts';
import { isGoogleErrorReturn } from './screens.ts';
import { SignedInShell } from './shells/SignedInShell.tsx';
import { SignedOutShell } from './shells/SignedOutShell.tsx';
import { useAnswer } from './useAnswer.ts';
import { useTitle } from './useTitle.ts';

/**
 * Opens Check your email, carrying the address in memory only.
 * PageChanges clears the session's request once that screen is showing: clearing it
 * any sooner would redraw the old address first, and send the person to Sign in.
 */
function GoCheckEmail({ email }: { email: string }) {
  carryCheckEmail({ email, from: 'sign_in' });
  return <Navigate to="/check-email" replace />;
}

/** Changes when another person's session takes this one's place. */
function usePersonKey() {
  const { state } = useAuth();
  return state.status === 'signed_in' ? state.userId : undefined;
}

/** To the signed-in person's own home. The role comes from the server, never from storage. */
function GoHome() {
  const { api } = useAuth();
  const answer = useAnswer(api.getMe);
  if (answer?.kind === 'ok') {
    return <Navigate to={HOMES[ROLE_HOME[answer.data.role]].path} replace />;
  }
  // These two change the session, and the screen follows the session.
  if (!answer || answer.kind === 'signed_out' || answer.kind === 'email_unverified') {
    return <FirstLoad />;
  }
  return <ErrorPage kind={answer.kind} reference={answer.reference} />;
}

export function RootRoute() {
  const { state } = useAuth();
  const { search, hash } = useLocation();
  const person = usePersonKey();
  // A late return from Google lands here; the return page words it.
  if (isGoogleErrorReturn(search)) {
    return <Navigate to={{ pathname: '/google-callback', search, hash }} replace />;
  }
  const access = rootAccess(state);
  if (access === 'go_home') return <GoHome key={person} />;
  if (access === 'go_sign_in') return <Navigate to="/sign-in" replace />;
  if (state.status === 'signed_out' && state.checkEmail) {
    return <GoCheckEmail email={state.checkEmail} />;
  }
  return <FirstLoad />;
}

/** Sign in, sign up, check your email and forgot password, in one shell. */
export function GuestRoutes() {
  const { state, google } = useAuth();
  const { pathname, search, hash, key, state: passed } = useLocation();
  const navigate = useNavigate();
  // An account with no profile: the 403 page takes the whole screen, not the shell's box.
  const [noProfile, setNoProfile] = useState<{ reference: string; key: string } | null>(null);
  const person = usePersonKey();
  // A link screen asked these screens to show beside whoever is signed in here. It holds
  // while the person moves among them, until someone else signs in. Back from Google's
  // page, which loads the app again, brings it back.
  const asked = asksToStay(passed);
  const [flag, setFlag] = useState<{ beside: string | undefined } | null>(() => {
    const [load] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return flagAfterBack(google.stayedBeside(), load?.type);
  });
  // Used once: the state above holds it now. A later visit to these screens in the same
  // page load, for example Back after that person signs in, goes home as usual.
  useEffect(() => google.forgetStay(), [google]);
  if (asked && !flag) setFlag({ beside: person });
  const stays = flag !== null && (state.status !== 'signed_in' || person === flag.beside);
  const access = guestAccess(state, stays);
  // Once read, the flag leaves the history entry, so that neither Back nor a reload can
  // use it again. The screen has copied what else was there while it was first drawn.
  const read = asked && access === 'allow';
  useEffect(() => {
    if (read) void navigate({ pathname, search, hash }, { replace: true, state: null });
  }, [read, pathname, search, hash, navigate]);
  if (access === 'go_home') return <GoHome key={person} />;
  if (state.status === 'signed_out' && state.checkEmail) {
    if (pathname !== '/check-email') return <GoCheckEmail email={state.checkEmail} />;
    // Already there: the screen still needs the address, before it is drawn.
    carryCheckEmail({ email: state.checkEmail, from: 'sign_in' });
  }
  if (access === 'loading') return <FirstLoad />;
  if (noProfile?.key === key) {
    return <ErrorPage kind="no_profile" reference={noProfile.reference} />;
  }
  const guest: GuestContext = {
    stays,
    showNoProfile: (reference) => setNoProfile({ reference, key }),
  };
  return (
    <SignedOutShell>
      <Outlet context={guest} />
    </SignedOutShell>
  );
}

/** Shows `children` to a signed-in person only. */
export function Protected({ children, signedOut }: { children: ReactNode; signedOut: ReactNode }) {
  const { state } = useAuth();
  const [wasSignedIn, setWasSignedIn] = useState(false);
  if (state.status === 'signed_in' && !wasSignedIn) setWasSignedIn(true);
  const person = usePersonKey();

  const access = homeAccess(state, wasSignedIn);
  if (access === 'allow') return <Fragment key={person}>{children}</Fragment>;
  if (access === 'unauthenticated') return signedOut;
  if (access === 'go_sign_in') return <Navigate to="/sign-in" replace />;
  if (state.status === 'signed_out' && state.checkEmail) {
    return <GoCheckEmail email={state.checkEmail} />;
  }
  return <FirstLoad />;
}

/** 403 inside the shell, which needs the name and role from another request. */
export function Forbidden({ reference }: { reference: string }) {
  const { api } = useAuth();
  const answer = useAnswer(api.getMe);
  if (!answer) return <FirstLoad />;
  return (
    <ErrorPage
      kind="forbidden"
      reference={reference}
      person={answer.kind === 'ok' ? answer.data : undefined}
    />
  );
}

function HomeScreen({ home }: { home: Home }) {
  const { api } = useAuth();
  const answer = useAnswer(() => api.getHome(home));
  useTitle(HOME_PAGES[home].title);

  if (!answer) {
    return (
      <SignedInShell home={home}>
        <LoadingPill />
      </SignedInShell>
    );
  }
  if (answer.kind === 'ok') {
    const { name, role } = answer.data;
    return (
      <SignedInShell person={{ name, role }}>
        <HomePage home={home} />
      </SignedInShell>
    );
  }
  if (answer.kind === 'signed_out' || answer.kind === 'email_unverified') return <FirstLoad />;
  if (answer.kind === 'forbidden') return <Forbidden reference={answer.reference} />;
  return <ErrorPage kind={answer.kind} reference={answer.reference} />;
}

export function HomeRoute({ home }: { home: Home }) {
  // A new key asks the server again each time the page is opened.
  const { key } = useLocation();
  return (
    <Protected signedOut={<ErrorPage kind="unauthenticated" />}>
      <HomeScreen key={`${home}-${key}`} home={home} />
    </Protected>
  );
}

function SignedInNotFound() {
  const { api } = useAuth();
  const answer = useAnswer(api.getMe);
  if (!answer || answer.kind === 'signed_out' || answer.kind === 'email_unverified') {
    return <FirstLoad />;
  }
  if (answer.kind === 'no_profile') return <ErrorPage kind="no_profile" reference={answer.reference} />;
  return <ErrorPage kind="not_found" person={answer.kind === 'ok' ? answer.data : undefined} />;
}

export function NotFoundRoute() {
  const { key } = useLocation();
  return (
    <Protected signedOut={<ErrorPage kind="not_found" />}>
      <SignedInNotFound key={key} />
    </Protected>
  );
}
