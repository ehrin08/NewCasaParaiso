// The dated changes, as a table or cards, 15 to a page, with End and Remove (opening hours
// screen spec, sections 4.3 and 8).

import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { DatedChange, OpeningHours } from '../../../shared/api.ts';
import type { ApiResult } from '../../auth/api.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { Button } from '../../app/components/Button.tsx';
import { buttonClass } from '../../app/components/buttonClass.ts';
import { Dialog } from '../../app/components/Dialog.tsx';
import { EmptyState } from '../../app/components/EmptyState.tsx';
import { FormAlert } from '../../app/components/FormAlert.tsx';
import { useToast } from '../../app/components/toastContext.ts';
import { useAlive } from '../../app/useAlive.ts';
import { useMediaQuery } from '../../app/useMediaQuery.ts';
import { type AccessRefusal, loadProblem } from '../services/ServicesRoute.tsx';
import {
  type Action,
  askText,
  countLine,
  dateLines,
  pageOfChanges,
  refusedAction,
  statusOf,
  timesText,
} from './changes.ts';
import type { HoursCarried } from './HoursRoute.tsx';
import { HOURS_PATH, TYPE_WORDS } from './words.ts';

interface Asking {
  /** As it was when the button was pressed, and the day it was then. */
  change: DatedChange;
  today: string;
  action: Action;
  refusal: (ReturnType<typeof refusedAction> & { lost: boolean }) | null;
  attempt: number;
}

interface Props {
  changes: DatedChange[];
  today: string;
  page: number;
  turnTo: (page: number) => void;
  put: (hours: OpeningHours) => void;
  reload: () => Promise<ApiResult<OpeningHours>>;
  refuse: (refusal: AccessRefusal) => void;
}

export function ChangeList({ changes, today, page, turnTo, put, reload, refuse }: Props) {
  const { api } = useAuth();
  const toast = useToast();
  const alive = useAlive();
  const { search } = useLocation();
  const wide = useMediaQuery('(min-width: 1024px)');
  const shown = pageOfChanges(changes, page);
  const count = useRef<HTMLParagraphElement>(null);
  const section = useRef<HTMLElement>(null);

  const [asking, setAsking] = useState<Asking | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const attempts = useRef(0);
  /** Why the list could not be read again. */
  const [failure, setFailure] = useState<string[] | null>(null);

  /** Raised to move focus to the count line, or to the empty state's title. */
  const [focusList, setFocusList] = useState(0);
  useEffect(() => {
    if (!focusList) return;
    section.current
      ?.querySelector<HTMLElement>('.count:not(:empty), .empty h2, .alert')
      ?.focus();
  }, [focusList]);

  async function send(asked: Asking) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    const result = await (asked.action === 'end'
      ? api.endDatedChange(asked.change.id)
      : api.removeDatedChange(asked.change.id));
    if (!alive.current) return;
    busy.current = false;
    setPending(false);

    switch (result.kind) {
      case 'ok':
        put(result.data);
        setAsking(null);
        setFailure(null);
        toast(asked.action === 'end' ? 'Change ended.' : 'Change removed.');
        setFocusList((n) => n + 1);
        return;
      case 'signed_out':
      case 'email_unverified':
        return;
      case 'forbidden':
      case 'no_profile':
      case 'unauthenticated':
        return refuse(result);
      default: {
        // Once an answer was lost, the change may be done, whatever a later try says.
        const lost = asked.refusal?.lost || result.kind === 'unavailable';
        setAsking({
          ...asked,
          attempt: ++attempts.current,
          refusal: { ...refusedAction(result, lost), lost },
        });
      }
    }
  }

  async function readAgain() {
    setAsking(null);
    const result = await reload();
    if (!alive.current) return;
    if (
      result.kind === 'forbidden' ||
      result.kind === 'no_profile' ||
      result.kind === 'unauthenticated'
    ) {
      return refuse(result);
    }
    setFailure(result.kind !== 'ok' && 'reference' in result ? loadProblem(result) : null);
    setFocusList((n) => n + 1);
  }

  /** "Keep change", "Close" and Escape. */
  function close() {
    if (busy.current) return;
    // After a lost answer the list may be out of date.
    if (asking?.refusal?.lost) void readAgain();
    else setAsking(null);
  }

  const actions = (change: DatedChange) =>
    change.action && (
      <Button
        variant="secondary"
        small
        onClick={() =>
          setAsking({ change, today, action: change.action!, refusal: null, attempt: 0 })
        }
      >
        {change.action === 'end' ? 'End' : 'Remove'}
        <span className="visually-hidden">
          {' '}
          {TYPE_WORDS[change.type]}, {dateLines(change).join(', ')}
        </span>
      </Button>
    );

  const badge = (change: DatedChange) => {
    const status = statusOf(change, today);
    return <span className={status === 'Now' ? 'badge badge-on' : 'badge badge-off'}>{status}</span>;
  };

  const dates = (change: DatedChange) =>
    dateLines(change).map((line) => (
      <span className="line" key={line}>
        {line}
      </span>
    ));

  const table = (
    <table className="table">
      <caption className="visually-hidden">Changes</caption>
      <thead>
        <tr>
          {['Dates', 'Type', 'Times', 'Reason', 'Status', 'Actions'].map((name) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.rows.map((change) => (
          <tr key={change.id}>
            <th scope="row">{dates(change)}</th>
            <td className="part">{TYPE_WORDS[change.type]}</td>
            <td className="part">{timesText(change)}</td>
            <td className="reason">{change.reason}</td>
            <td className="short">{badge(change)}</td>
            <td className="short">{actions(change)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const cards = (
    <ul className="cards">
      {shown.rows.map((change) => (
        <li key={change.id}>
          <div className="card-head">
            <h3>{dates(change)}</h3>
            {badge(change)}
          </div>
          <p>
            {TYPE_WORDS[change.type]} · {timesText(change)}
          </p>
          <p>{change.reason}</p>
          {actions(change)}
        </li>
      ))}
    </ul>
  );

  let body;
  if (failure) {
    body = (
      <>
        <FormAlert tone="error" lines={failure} />
        <p className="empty-action">
          <Button variant="secondary" small onClick={() => void readAgain()}>
            Try again
          </Button>
        </p>
      </>
    );
  } else if (!changes.length) {
    body = (
      <EmptyState
        title="No changes"
        focusable
        action={
          <Link
            className={buttonClass({ variant: 'secondary', small: true })}
            to={`${HOURS_PATH}/new`}
            state={{ list: search } satisfies HoursCarried}
          >
            Add change
          </Link>
        }
      >
        Dates you add appear here and on the calendar.
      </EmptyState>
    );
  } else {
    body = (
      <>
        <p className="count" role="status" tabIndex={-1} ref={count}>
          {countLine(shown)}
        </p>
        {wide ? table : cards}
        {shown.pages > 1 && (
          <nav className="pager" aria-label="Pages">
            <Button
              variant="secondary"
              small
              unavailable={shown.page === 1}
              onClick={() => {
                turnTo(shown.page - 1);
                count.current?.focus();
              }}
            >
              Previous
            </Button>
            <span>
              Page {shown.page} of {shown.pages}
            </span>
            <Button
              variant="secondary"
              small
              unavailable={shown.page === shown.pages}
              onClick={() => {
                turnTo(shown.page + 1);
                count.current?.focus();
              }}
            >
              Next
            </Button>
          </nav>
        )}
      </>
    );
  }

  const ask = asking && askText(asking.change, asking.action, asking.today);

  return (
    <section className="hours-section changes" ref={section}>
      <h2>Changes</h2>
      {body}
      {asking &&
        ask &&
        (asking.refusal ? (
          <Dialog
            title={asking.refusal.title}
            message={asking.refusal.message}
            alert
            attempt={asking.attempt}
            onClose={close}
          >
            <Button
              small
              pending={pending}
              onClick={() => {
                if (asking.refusal?.button === 'Reload') void readAgain();
                else void send(asking);
              }}
            >
              {asking.refusal.button}
            </Button>
            <Button variant="secondary" small unavailable={pending} onClick={close}>
              Close
            </Button>
          </Dialog>
        ) : (
          <Dialog title={ask.title} message={ask.message} onClose={close}>
            <Button
              small
              pending={pending}
              pendingLabel={ask.pending}
              onClick={() => void send(asking)}
            >
              {ask.button}
            </Button>
            <Button variant="secondary" small data-focus unavailable={pending} onClick={close}>
              Keep change
            </Button>
          </Dialog>
        ))}
    </section>
  );
}
