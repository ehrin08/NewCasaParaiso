// The month as a table, Sunday first (opening hours screen spec, section 4.2). Every state,
// time and reason is the server's. Cells are not buttons or links.

import type { OpeningDay, OpeningDays } from '../../../shared/api.ts';
import { formatMonth, monthGrid } from '../../../shared/hours.ts';
import { cellSentence, changedDays } from './calendar.ts';
import { rangeText, STATE_WORDS } from './words.ts';

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function Cell({
  date,
  today,
  day,
  wide,
}: {
  date: string;
  today: string;
  day: OpeningDay | undefined;
  wide: boolean;
}) {
  const past = date < today;
  const isToday = date === today;
  const classes = [past ? 'day-past' : day && `day-${day.state}`, isToday && 'today']
    .filter(Boolean)
    .join(' ');
  const number = Number(date.slice(8));

  return (
    <td
      className={classes || undefined}
      data-date={date}
      aria-current={isToday ? 'date' : undefined}
    >
      <span className="visually-hidden">{cellSentence(date, today, day)}</span>
      <div aria-hidden="true">
        <span className={isToday && !wide ? 'day-number day-number-round' : 'day-number'}>
          {number}
        </span>
        {!past && day && !wide && (
          <span className="day-state">{STATE_WORDS[day.state].letter}</span>
        )}
        {wide && isToday && <span className="day-today">Today</span>}
        {!past && day && wide && (
          <>
            <span className="day-state">{STATE_WORDS[day.state].word}</span>
            {day.open.map((range) => (
              <span className="day-time" key={range.from}>
                {rangeText(range.from, range.to)}
              </span>
            ))}
            {day.state !== 'open' &&
              day.reasons.map((reason, index) => (
                <span className="day-reason" key={index}>
                  {reason}
                </span>
              ))}
          </>
        )}
      </div>
    </td>
  );
}

export function Calendar({
  month,
  days,
  usualRange,
  wide,
}: {
  month: string;
  days: OpeningDays;
  usualRange: string;
  /** 768 px and up. */
  wide: boolean;
}) {
  const byDate = new Map(days.days.map((day) => [day.date, day]));
  const changed = wide ? [] : changedDays(days.days);
  const title = formatMonth(month);

  return (
    <>
      <table className="calendar">
        <caption className="visually-hidden">Opening hours, {title}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th key={weekday} scope="col">
                <span aria-hidden="true">{weekday.slice(0, 3)}</span>
                <span className="visually-hidden">{weekday}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month).map((week, row) => (
            <tr key={row}>
              {week.map((date, column) =>
                date ? (
                  <Cell
                    key={date}
                    date={date}
                    today={days.today}
                    day={byDate.get(date)}
                    wide={wide}
                  />
                ) : (
                  <td key={column} />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!wide && (
        <>
          <p className="calendar-key">
            C Closed. P Part closed. S Special hours. Days with no letter are open {usualRange}.
          </p>
          <div className="changed-days">
            <h3>Changed days in {title}</h3>
            {changed.length ? (
              <ul>
                {changed.map((entry) => (
                  <li key={entry.key}>
                    <span>{entry.when}</span>
                    <span>{entry.what}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No changed days this month.</p>
            )}
          </div>
        </>
      )}
    </>
  );
}
