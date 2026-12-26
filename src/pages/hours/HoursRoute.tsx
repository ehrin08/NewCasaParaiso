// The three opening hours screens: who may see them, the one read of the hours, and what
// surrounds the page or a form (opening hours screen spec, sections 2 and 7).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { OpeningHours } from '../../../shared/api.ts';
import type { ApiResult } from '../../auth/api.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { asAnswer } from '../../app/answer.ts';
import { Button } from '../../app/components/Button.tsx';
import { buttonClass } from '../../app/components/buttonClass.ts';
import { FormAlert } from '../../app/components/FormAlert.tsx';
import { LoadingPill } from '../../app/components/LoadingPill.tsx';
import { PageHeading } from '../../app/components/PageHeading.tsx';
import { ErrorPage } from '../../app/ErrorPage.tsx';
import { FirstLoad } from '../../app/FirstLoad.tsx';
import { Forbidden, Protected } from '../../app/gates.tsx';
import { SignedInShell } from '../../app/shells/SignedInShell.tsx';
import { useAlive } from '../../app/useAlive.ts';
import { useAnswer } from '../../app/useAnswer.ts';
import { useTitle } from '../../app/useTitle.ts';
import { useVisit } from '../../app/useVisit.ts';
import { type AccessRefusal, loadProblem } from '../services/ServicesRoute.tsx';
import { readAddress } from './calendar.ts';
import { ChangeForm } from './ChangeForm.tsx';
import { Overview } from './Overview.tsx';
import { useMonth } from './useMonth.ts';
import { UsualForm } from './UsualForm.tsx';
import { HOURS_PATH } from './words.ts';

export type HoursPage = 'main' | 'usual' | 'add';

export const HOURS_ROUTES: { path: string; page: HoursPage }[] = [
  { path: HOURS_PATH, page: 'main' },
  { path: `${HOURS_PATH}/usual`, page: 'usual' },
  { path: `${HOURS_PATH}/new`, page: 'add' },
];

const TITLES: Record<HoursPage, string> = {
  main: 'Opening hours',
  usual: 'Change usual hours',
  add: 'Add a change',
};

/** What a screen leaves for the next: where the list was, and where focus goes. */
export interface HoursCarried {
  list?: string;
  focus?: 'usual';
}

/** Its own part, so that an error page shown instead keeps its own title. */
function Title({ page }: { page: string }) {
  useTitle(page);
  return null;
}

function useHours() {
  const { api } = useAuth();
  const [answer, setAnswer] = useState<ApiResult<OpeningHours> | null>(null);
  const alive = useAlive();
  /** The answer of the latest save on this screen. */
  const saved = useRef<OpeningHours | null>(null);

  useEffect(() => {
    let current = true;
    void asAnswer(api.getOpeningHours).then((result) => {
      if (current) setAnswer(result);
    });
    return () => {
      current = false;
    };
  }, [api]);

  return {
    answer,
    async retry() {
      setAnswer(null);
      const result = await asAnswer(api.getOpeningHours);
      if (alive.current) setAnswer(result);
    },
    /** Reads them again while the screen stays. A failure leaves what is there. */
    reload: useCallback(async () => {
      const before = saved.current;
      const result = await asAnswer(api.getOpeningHours);
      // A save was answered meanwhile: this answer may be older than it.
      if (saved.current && saved.current !== before) {
        return { kind: 'ok' as const, data: saved.current };
      }
      if (alive.current && result.kind === 'ok') setAnswer(result);
      return result;
    }, [api, alive]),
    /** What a save answered with. */
    put: useCallback((data: OpeningHours) => {
      saved.current = data;
      setAnswer({ kind: 'ok', data });
    }, []),
  };
}

/** A refusal for who the person is, which takes the whole screen. */
const isAccess = <T,>(answer: ApiResult<T> | null | undefined) =>
  answer?.kind === 'forbidden' ||
  answer?.kind === 'no_profile' ||
  answer?.kind === 'unauthenticated' ||
  answer?.kind === 'signed_out' ||
  answer?.kind === 'email_unverified'
    ? answer
    : null;

function HoursScreen({ page }: { page: HoursPage }) {
  const { api } = useAuth();
  const home = useAnswer(() => api.getHome('admin'));
  const hours = useHours();
  const { search, state } = useLocation();
  const carried = (state ?? {}) as HoursCarried;
  const heading = useRef<HTMLHeadingElement>(null);
  const [refused, setRefused] = useState<AccessRefusal | null>(null);
  const [triedAgain, setTriedAgain] = useState(false);

  const answer = hours.answer;
  const data = answer?.kind === 'ok' ? answer.data : null;
  const current = data?.today.slice(0, 7);
  const address = current ? readAddress(new URLSearchParams(search), current) : null;
  const month = useMonth(page === 'main' ? (address?.month ?? null) : null, data);

  // Midnight passed after the hours were read: read them again. Only a day later than any
  // read for before asks again, so answers that disagree cannot loop.
  const daysToday = month.shown?.result.kind === 'ok' ? month.shown.result.data.today : null;
  const readFor = useRef('');
  const { reload } = hours;
  useEffect(() => {
    if (!data || !daysToday || daysToday <= data.today || daysToday <= readFor.current) return;
    readFor.current = daysToday;
    void reload();
  }, [data, daysToday, reload]);

  function tryAgain() {
    // The button goes away. The heading stays, and a second failure takes focus itself.
    heading.current?.focus();
    setTriedAgain(true);
    void hours.retry();
  }

  // Any of the answers may be the first to say who this is not.
  const access =
    refused ??
    (home && home.kind !== 'ok' ? home : null) ??
    isAccess(answer) ??
    isAccess(month.shown?.result);
  if (access) {
    if (access.kind === 'signed_out' || access.kind === 'email_unverified') return <FirstLoad />;
    if (access.kind === 'forbidden') return <Forbidden reference={access.reference} />;
    return <ErrorPage kind={access.kind} reference={access.reference} />;
  }

  const person = home?.kind === 'ok' ? { name: home.data.name, role: home.data.role } : undefined;
  // The page shows once the first month has been answered too.
  const ready = person && data && (page !== 'main' || month.shown);

  let body = <LoadingPill />;
  if (person && answer && answer.kind !== 'ok') {
    body = (
      <>
        <FormAlert
          tone="error"
          lines={loadProblem(answer as { kind: string; reference: string })}
          autoFocus={triedAgain}
        />
        <p className="empty-action">
          <Button onClick={tryAgain}>Try again</Button>
        </p>
      </>
    );
  } else if (ready && page === 'main') {
    body = (
      <Overview
        hours={data}
        address={address!}
        month={month}
        focusUsual={carried.focus === 'usual'}
        put={hours.put}
        reload={hours.reload}
        refuse={setRefused}
      />
    );
  } else if (ready && page === 'usual') {
    body = (
      <UsualForm
        usual={data.usual}
        heading={heading}
        reload={hours.reload}
        refuse={setRefused}
      />
    );
  } else if (ready) {
    body = <ChangeForm hours={data} refuse={setRefused} />;
  }

  return (
    <SignedInShell person={person} home="admin">
      <div className="page">
        <Title page={TITLES[page]} />
        {page !== 'main' && (
          <Link className="back" to={HOURS_PATH + (carried.list ?? '')}>
            Back to opening hours
          </Link>
        )}
        <div className="page-head">
          <PageHeading ref={heading}>{TITLES[page]}</PageHeading>
          {page === 'main' && ready && (
            <Link
              className={buttonClass({ small: true })}
              to={`${HOURS_PATH}/new`}
              state={{ list: search } satisfies HoursCarried}
            >
              Add change
            </Link>
          )}
        </div>
        {body}
      </div>
    </SignedInShell>
  );
}

export function HoursRoute({ page }: { page: HoursPage }) {
  const visit = useVisit();
  return (
    <Protected signedOut={<ErrorPage kind="unauthenticated" />}>
      <HoursScreen key={visit} page={page} />
    </Protected>
  );
}
