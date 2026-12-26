// The main page: usual hours, the month calendar and the list of changes (opening hours
// screen spec, sections 4 and 7).

import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { OpeningHours } from '../../../shared/api.ts';
import { formatMonth } from '../../../shared/hours.ts';
import type { ApiResult } from '../../auth/api.ts';
import { Button } from '../../app/components/Button.tsx';
import { buttonClass } from '../../app/components/buttonClass.ts';
import { FormAlert } from '../../app/components/FormAlert.tsx';
import { useMediaQuery } from '../../app/useMediaQuery.ts';
import { type AccessRefusal, loadProblem } from '../services/ServicesRoute.tsx';
import { addMonths, type Address, writeAddress } from './calendar.ts';
import { Calendar } from './Calendar.tsx';
import { ChangeList } from './ChangeList.tsx';
import type { HoursCarried } from './HoursRoute.tsx';
import type { Month } from './useMonth.ts';
import { HOURS_PATH, rangeText } from './words.ts';

/** The server answers for no later month (design 0005, section 9). */
const LAST_MONTH = '2099-12';

interface Props {
  hours: OpeningHours;
  address: Address;
  month: Month;
  focusUsual: boolean;
  put: (hours: OpeningHours) => void;
  reload: () => Promise<ApiResult<OpeningHours>>;
  refuse: (refusal: AccessRefusal) => void;
}

export function Overview({ hours, address, month, focusUsual, put, reload, refuse }: Props) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const wide = useMediaQuery('(min-width: 768px)');
  const current = hours.today.slice(0, 7);
  const usualLink = useRef<HTMLAnchorElement>(null);
  const monthHeading = useRef<HTMLHeadingElement>(null);
  const { usual } = hours;
  const range = rangeText(usual.opensAt, usual.closesAt);
  const gap = usual.cleaningGapMinutes;
  const shown = month.shown!;

  // Only on arrival, after saving the usual hours.
  const arrived = useRef(focusUsual);
  useEffect(() => {
    if (arrived.current) usualLink.current?.focus();
  }, []);

  // Replaces the history entry, so the page stays and focus does not move.
  const go = (next: Address) =>
    void navigate({ search: writeAddress(next, current) }, { replace: true });
  const toMonth = (wanted: string) => go({ ...address, month: wanted });

  return (
    <>
      <section className="usual-card">
        <h2>Usual hours</h2>
        <p>Every day, {range}</p>
        <p>
          Cleaning gap: {gap} minute{gap === 1 ? '' : 's'}
        </p>
        <Link
          ref={usualLink}
          className={buttonClass({ variant: 'secondary', small: true })}
          to={`${HOURS_PATH}/usual`}
          state={{ list: search } satisfies HoursCarried}
        >
          Change usual hours
        </Link>
      </section>

      <section className="hours-section">
        <div className="month-head">
          <div role="status">
            <h2 ref={monthHeading} tabIndex={-1}>
              {formatMonth(shown.month)}
            </h2>
          </div>
          <div className="month-buttons">
            <Button
              variant="secondary"
              small
              unavailable={address.month === current}
              onClick={() => toMonth(addMonths(address.month, -1))}
            >
              Previous month
            </Button>
            <Button
              variant="secondary"
              small
              unavailable={address.month >= LAST_MONTH}
              onClick={() => toMonth(addMonths(address.month, 1))}
            >
              Next month
            </Button>
            {address.month > current && (
              <Button
                variant="secondary"
                small
                onClick={() => {
                  monthHeading.current?.focus();
                  toMonth(current);
                }}
              >
                This month
              </Button>
            )}
          </div>
        </div>
        {shown.result.kind === 'ok' ? (
          <Calendar
            month={shown.month}
            days={shown.result.data}
            usualRange={range}
            wide={wide}
          />
        ) : (
          'reference' in shown.result && (
            <>
              <FormAlert
                key={`${shown.month} ${month.retried}`}
                tone="error"
                lines={loadProblem(shown.result)}
                autoFocus={month.retried === shown.month}
              />
              <p className="empty-action">
                <Button variant="secondary" small onClick={month.retry}>
                  Try again
                </Button>
              </p>
            </>
          )
        )}
      </section>

      <ChangeList
        changes={hours.changes}
        today={hours.today}
        page={address.page}
        turnTo={(page) => go({ ...address, page })}
        put={put}
        reload={reload}
        refuse={refuse}
      />
    </>
  );
}
