// The six Services screens: who may see them, the one read of the catalogue, and what
// surrounds a list or a form (catalogue screen spec, sections 2, 3.7 and 4.5).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigationType, useParams } from 'react-router';
import type { Catalogue, CatalogueAddon, CatalogueService } from '../../../shared/api.ts';
import type { ApiResult } from '../../auth/api.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { problemAlert } from '../../app/alerts.ts';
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
import { ItemForm } from './ItemForm.tsx';
import { ItemList } from './ItemList.tsx';
import type { Kind } from './list.ts';
import { type Carried, WORDS } from './words.ts';

export interface View {
  kind: Kind;
  page: 'list' | 'add' | 'edit';
}

export const SERVICE_ROUTES: (View & { path: string })[] = [
  { path: '/admin/services', kind: 'service', page: 'list' },
  { path: '/admin/services/new', kind: 'service', page: 'add' },
  { path: '/admin/services/edit/:key', kind: 'service', page: 'edit' },
  { path: '/admin/services/add-ons', kind: 'addon', page: 'list' },
  { path: '/admin/services/add-ons/new', kind: 'addon', page: 'add' },
  { path: '/admin/services/add-ons/edit/:key', kind: 'addon', page: 'edit' },
];

/** A save or switch refused for who the person is: a whole error page. */
export type AccessRefusal = Extract<
  ApiResult<never>,
  { kind: 'forbidden' | 'no_profile' | 'unauthenticated' }
>;

export function loadProblem(result: { kind: string; reference: string }): string[] {
  if (result.kind === 'rate_limited') return problemAlert({ kind: 'rate_limited' }).lines;
  return [
    'We could not complete that request.',
    result.kind === 'unavailable'
      ? 'Check your connection, then try again.'
      : `Reference code: ${result.reference}`,
  ];
}

/** Its own part, so that an error page shown instead keeps its own title. */
function Title({ page }: { page: string }) {
  useTitle(page);
  return null;
}

function useCatalogue() {
  const { api } = useAuth();
  const [answer, setAnswer] = useState<ApiResult<Catalogue> | null>(null);
  const alive = useAlive();

  useEffect(() => {
    let current = true;
    void asAnswer(api.getCatalogue).then((result) => {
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
      const result = await asAnswer(api.getCatalogue);
      if (alive.current) setAnswer(result);
    },
    /** Reads it again while the screen stays. A failure leaves what is there. */
    reload: useCallback(async () => {
      const result = await asAnswer(api.getCatalogue);
      if (alive.current && result.kind === 'ok') setAnswer(result);
      return result;
    }, [api, alive]),
    /** Puts a saved item in its place, without asking again. */
    put(kind: Kind, item: CatalogueService | CatalogueAddon) {
      setAnswer((current) => {
        if (current?.kind !== 'ok') return current;
        const name = kind === 'service' ? 'services' : 'addons';
        const items = current.data[name].map((old) => (old.id === item.id ? item : old));
        return { kind: 'ok', data: { ...current.data, [name]: items } };
      });
    },
  };
}

function Tabs() {
  return (
    <nav className="tabs" aria-label="Catalogue">
      <NavLink to={WORDS.service.path} end>
        {WORDS.service.list}
      </NavLink>
      <NavLink to={WORDS.addon.path} end>
        {WORDS.addon.list}
      </NavLink>
    </nav>
  );
}

function ServicesScreen({ kind, page }: View) {
  const { api } = useAuth();
  const home = useAnswer(() => api.getHome('admin'));
  const catalogue = useCatalogue();
  const { key } = useParams();
  const carried = (useLocation().state ?? {}) as Carried;
  const heading = useRef<HTMLHeadingElement>(null);
  const [refused, setRefused] = useState<AccessRefusal | null>(null);
  const [triedAgain, setTriedAgain] = useState(false);

  function tryAgain() {
    // The button goes away. The heading stays, and a second failure takes focus itself.
    heading.current?.focus();
    setTriedAgain(true);
    void catalogue.retry();
  }

  const answer = catalogue.answer;
  // Either answer may be the first to say who this is not.
  const access =
    refused ??
    (home && home.kind !== 'ok' ? home : null) ??
    (answer?.kind === 'forbidden' ||
    answer?.kind === 'no_profile' ||
    answer?.kind === 'unauthenticated' ||
    answer?.kind === 'signed_out' ||
    answer?.kind === 'email_unverified'
      ? answer
      : null);
  if (access) {
    if (access.kind === 'signed_out' || access.kind === 'email_unverified') return <FirstLoad />;
    if (access.kind === 'forbidden') return <Forbidden reference={access.reference} />;
    return <ErrorPage kind={access.kind} reference={access.reference} />;
  }

  const words = WORDS[kind];
  const person = home?.kind === 'ok' ? { name: home.data.name, role: home.data.role } : undefined;
  const data = person && answer?.kind === 'ok' ? answer.data : null;
  const items = data ? (kind === 'service' ? data.services : data.addons) : [];
  const item =
    page === 'edit'
      ? items.find((one) => ('slug' in one ? one.slug : one.code) === key)
      : undefined;
  if (data && page === 'edit' && !item) return <ErrorPage kind="not_found" person={person} />;

  const title =
    page === 'list'
      ? words.list
      : page === 'add'
        ? words.addTitle
        : `Edit ${item ? item.name : words.noun}`;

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
  } else if (data && page === 'list') {
    body = (
      <ItemList
        kind={kind}
        catalogue={data}
        heading={heading}
        put={catalogue.put}
        reload={catalogue.reload}
        refuse={setRefused}
      />
    );
  } else if (data) {
    body = (
      <ItemForm
        kind={kind}
        item={item ?? null}
        addons={data.addons}
        heading={heading}
        reload={catalogue.reload}
        refuse={setRefused}
      />
    );
  }

  return (
    <SignedInShell person={person} home="admin">
      <div className="page">
        <Title page={title} />
        {page === 'list' ? (
          <Tabs />
        ) : (
          <Link className="back" to={words.path + (carried.list ?? '')}>
            Back to {kind === 'service' ? 'services' : 'add-ons'}
          </Link>
        )}
        <div className="page-head">
          <PageHeading ref={heading}>{title}</PageHeading>
          {page === 'list' && data && items.length > 0 && (
            <Link className={buttonClass({ small: true })} to={`${words.path}/new`}>
              {words.add}
            </Link>
          )}
        </div>
        {body}
      </div>
    </SignedInShell>
  );
}

/**
 * A new key, and so a new question to the server, each time a screen is opened. Changing
 * the filters replaces the history entry and keeps the screen.
 */
function useVisit() {
  const { key, pathname } = useLocation();
  const replaced = useNavigationType() === 'REPLACE';
  const [visit, setVisit] = useState({ key, pathname });
  if (visit.pathname !== pathname || (!replaced && visit.key !== key)) {
    setVisit({ key, pathname });
  }
  return `${visit.pathname}-${visit.key}`;
}

export function ServicesRoute(view: View) {
  const visit = useVisit();
  return (
    <Protected signedOut={<ErrorPage kind="unauthenticated" />}>
      <ServicesScreen key={visit} {...view} />
    </Protected>
  );
}
