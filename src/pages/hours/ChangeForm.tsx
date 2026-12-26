// "Add a change" (opening hours screen spec, section 6).

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router';
import type { OpeningHours } from '../../../shared/api.ts';
import { formatDate, isLocalDate } from '../../../shared/hours.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { type AlertContent, problemAlert } from '../../app/alerts.ts';
import { asAnswer } from '../../app/answer.ts';
import { Button } from '../../app/components/Button.tsx';
import { buttonClass } from '../../app/components/buttonClass.ts';
import { Choice, ChoiceGroup } from '../../app/components/Choice.tsx';
import { FormAlert } from '../../app/components/FormAlert.tsx';
import { SelectField } from '../../app/components/SelectField.tsx';
import { TextField } from '../../app/components/TextField.tsx';
import { useToast } from '../../app/components/toastContext.ts';
import { useAlive } from '../../app/useAlive.ts';
import { useFields } from '../../app/useFields.ts';
import { useUnsavedWarning } from '../../app/useUnsavedWarning.ts';
import type { AccessRefusal } from '../services/ServicesRoute.tsx';
import { writeAddress } from './calendar.ts';
import { OUT_OF_DATE } from './changes.ts';
import {
  blankChange,
  changeBody,
  type ChangeField,
  changeErrors,
  changeSummary,
  CLOSING_TIMES,
  isChanged,
  OPENING_TIMES,
  partQuestion,
  reasonShown,
  takesTimes,
} from './form.ts';
import type { HoursCarried } from './HoursRoute.tsx';
import { UNCONFIRMED } from './UsualForm.tsx';
import { useRefusedFields } from './useRefusedFields.ts';
import { HOURS_PATH, TYPE_WORDS } from './words.ts';

const TYPE_HELP = {
  closed: 'Closed all day.',
  special_hours: 'Different opening hours.',
  partial_closure: 'Closed for some hours.',
};
const LENGTHS = [
  ['day', 'That day only'],
  ['until', 'Until a date'],
  ['forever', 'Until further notice'],
] as const;

const OVERLAP =
  'Special hours are already set on some of these dates. End or remove those first.';
const ALREADY_ADDED =
  'This change was already added, before you edited it. Check the list, and end or remove it if it is wrong.';

const CHOOSE: [string, string] = ['', 'Choose a time'];
const START_OPTIONS = [CHOOSE, ...OPENING_TIMES];
const END_OPTIONS = [CHOOSE, ...CLOSING_TIMES];

/** Whether the server has said that this part-day closure closes nothing (R23). A hint only. */
function useClosedAnyway(question: ReturnType<typeof partQuestion>) {
  const { api } = useAuth();
  const [closed, setClosed] = useState<string | null>(null);
  const asked = question && JSON.stringify(question);

  useEffect(() => {
    if (!asked) return;
    let current = true;
    void asAnswer(() => api.checkPartClosure(JSON.parse(asked))).then((result) => {
      // A late answer is about other dates or times. A failure says nothing.
      if (!current || result.kind !== 'ok') return;
      setClosed(result.data.closesOpenTime ? null : asked);
    });
    return () => {
      current = false;
    };
  }, [api, asked]);

  return asked !== null && closed === asked;
}

export function ChangeForm({
  hours,
  refuse,
}: {
  hours: OpeningHours;
  refuse: (refusal: AccessRefusal) => void;
}) {
  const { api } = useAuth();
  const toast = useToast();
  const alive = useAlive();
  const navigate = useNavigate();
  const carried = (useLocation().state ?? {}) as HoursCarried;
  const back = HOURS_PATH + (carried.list ?? '');

  // What the form was opened with, for the whole visit.
  const [{ today, lastDate, usual }] = useState(hours);
  const limits = { today, lastDate };
  // One key for this visit, kept through retries, so that a repeat never adds a second.
  const [requestKey] = useState(() => crypto.randomUUID());
  const fields = useFields<ChangeField>(blankChange(), (values) => changeErrors(values, limits));
  const { values } = fields;
  const refused = useRefusedFields(fields);
  const closedAnyway = useClosedAnyway(partQuestion(values, limits));

  const [alert, setAlert] = useState<AlertContent | null>(null);
  /** The server says this form's change is already there, or was. */
  const [added, setAdded] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  useUnsavedWarning(isChanged(values, blankChange()));

  const timed = takesTimes(values.type);
  const shown = (field: ChangeField) =>
    field === 'endsOn'
      ? values.howLong === 'until'
      : field === 'startTime' || field === 'endTime'
        ? timed
        : true;
  const errorOf = (field: ChangeField) => refused.errorOf(field, values);
  const bind = (field: ChangeField) => ({ ...fields.bind(field), error: errorOf(field) });
  const bindSelect = (field: ChangeField) => {
    const bound = bind(field);
    return { ...bound, onChange: (value: string) => bound.onChange({ target: { value } }) };
  };
  const dateWords = (date: string) => (isLocalDate(date) ? formatDate(date) : undefined);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    fields.dropWaiting();
    setAlert(null);
    setAdded(null);
    refused.clear();
    if (!fields.check()) return;
    const body = changeBody(values, requestKey, limits);
    if (!body) return;
    busy.current = true;
    setPending(true);
    const result = await api.addDatedChange(body);
    // Someone else's screen, or none: nothing of this save is shown.
    if (!alive.current) return;

    switch (result.kind) {
      case 'ok': {
        toast('Change added.');
        const current = result.data.today.slice(0, 7);
        const first = body.startsOn.slice(0, 7);
        const month = first > current ? first : current;
        return void navigate(HOURS_PATH + writeAddress({ month, page: 1 }, current), {
          replace: true,
        });
      }
      case 'signed_out':
      case 'email_unverified':
        return;
      case 'forbidden':
      case 'no_profile':
      case 'unauthenticated':
        return refuse(result);
    }

    busy.current = false;
    flushSync(() => setPending(false));
    const fail = (...lines: string[]) => setAlert({ tone: 'error', lines });
    switch (result.kind) {
      case 'hours_overlap':
        return fail(OVERLAP);
      case 'already_added':
        return setAdded(ALREADY_ADDED);
      case 'out_of_date':
        return setAdded(OUT_OF_DATE);
      case 'unavailable':
        return fail(UNCONFIRMED);
      case 'rate_limited':
        return setAlert(problemAlert(result));
      case 'invalid':
        if (refused.mark(result.fields, values, shown)) return;
    }
    setAlert(problemAlert({ kind: 'internal', reference: result.reference }));
  }

  return (
    <div className="item-form">
      {added && (
        <FormAlert tone="error" lines={[added]} autoFocus>
          <Button variant="secondary" small onClick={() => void navigate(HOURS_PATH)}>
            Go to opening hours
          </Button>
        </FormAlert>
      )}
      {alert && <FormAlert {...alert} autoFocus />}

      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        <ChoiceGroup legend="Type of change" error={errorOf('type')}>
          {Object.entries(TYPE_WORDS).map(([type, label], index) => (
            <Choice
              key={type}
              type="radio"
              name="type"
              label={label}
              help={TYPE_HELP[type as keyof typeof TYPE_HELP]}
              value={type}
              required
              ref={index === 0 ? fields.bind('type', false).ref : undefined}
              checked={values.type === type}
              // Another type clears the times.
              onChange={() => fields.update({ type, startTime: '', endTime: '' })}
            />
          ))}
        </ChoiceGroup>
        <TextField
          {...bind('startsOn')}
          type="date"
          label="First date"
          min={today}
          note={dateWords(values.startsOn)}
          required
        />
        <ChoiceGroup legend="How long">
          {LENGTHS.map(([howLong, label]) => (
            <Choice
              key={howLong}
              type="radio"
              name="howLong"
              label={label}
              value={howLong}
              checked={values.howLong === howLong}
              // Leaving "Until a date" clears the last date.
              onChange={() =>
                fields.update({ howLong, endsOn: howLong === 'until' ? values.endsOn : '' })
              }
            />
          ))}
        </ChoiceGroup>
        {shown('endsOn') && (
          <TextField
            {...bind('endsOn')}
            type="date"
            label="Last date"
            min={isLocalDate(values.startsOn) ? values.startsOn : today}
            note={dateWords(values.endsOn)}
            required
          />
        )}
        {timed && (
          <>
            <SelectField
              {...bindSelect('startTime')}
              label={values.type === 'special_hours' ? 'Opening time' : 'Closed from'}
              options={START_OPTIONS}
              required
            />
            <SelectField
              {...bindSelect('endTime')}
              label={values.type === 'special_hours' ? 'Closing time' : 'Closed until'}
              help="Midnight is the latest."
              options={END_OPTIONS}
              required
            />
          </>
        )}
        <TextField
          {...bind('reason')}
          label="Reason"
          help="Customers will see this on closed dates. Do not include names or health details. A record is kept even if you remove the change."
          autoComplete="off"
          required
        />
        <section className="summary-box" aria-labelledby="summary-title">
          <h2 id="summary-title">What will happen</h2>
          <div role="status">
            <p>{changeSummary(values, limits, usual)}</p>
            {closedAnyway && <p>The spa is already closed at that time.</p>}
          </div>
          {reasonShown(values) && <p>Reason shown to customers: {reasonShown(values)}</p>}
        </section>
        <div className="form-actions">
          <Button type="submit" pending={pending} pendingLabel="Adding...">
            Add change
          </Button>
          <Link className={buttonClass({ variant: 'secondary' })} to={back}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
