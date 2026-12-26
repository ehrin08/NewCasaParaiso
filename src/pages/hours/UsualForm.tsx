// "Change usual hours" (opening hours screen spec, section 5).

import { type FormEvent, type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router';
import type { OpeningHours, UsualHours } from '../../../shared/api.ts';
import type { ApiResult } from '../../auth/api.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { type AlertContent, problemAlert } from '../../app/alerts.ts';
import { Button } from '../../app/components/Button.tsx';
import { buttonClass } from '../../app/components/buttonClass.ts';
import { FormAlert } from '../../app/components/FormAlert.tsx';
import { SelectField } from '../../app/components/SelectField.tsx';
import { TextField } from '../../app/components/TextField.tsx';
import { useToast } from '../../app/components/toastContext.ts';
import { useAlive } from '../../app/useAlive.ts';
import { useFields } from '../../app/useFields.ts';
import { useUnsavedWarning } from '../../app/useUnsavedWarning.ts';
import { type AccessRefusal, loadProblem } from '../services/ServicesRoute.tsx';
import { STALE } from './changes.ts';
import {
  CLOSING_TIMES,
  isChanged,
  OPENING_TIMES,
  type UsualField,
  usualBody,
  usualErrors,
  usualSummary,
  valuesOfUsual,
} from './form.ts';
import type { HoursCarried } from './HoursRoute.tsx';
import { useRefusedFields } from './useRefusedFields.ts';
import { HOURS_PATH } from './words.ts';

export const UNCONFIRMED =
  'We could not confirm that this was saved. Check your connection, then try again.';

const NOT_AS_SHOWN = 'The usual hours are no longer as shown. Reload and check.';

interface Props {
  usual: UsualHours;
  heading: RefObject<HTMLHeadingElement | null>;
  reload: () => Promise<ApiResult<OpeningHours>>;
  refuse: (refusal: AccessRefusal) => void;
}

export function UsualForm({ usual, heading, reload, refuse }: Props) {
  const { api } = useAuth();
  const toast = useToast();
  const alive = useAlive();
  const navigate = useNavigate();
  const carried = (useLocation().state ?? {}) as HoursCarried;
  const back = HOURS_PATH + (carried.list ?? '');

  // The version the form was opened with, until "Reload". Never a newer one by itself,
  // or someone else's change would be written over.
  const [loaded, setLoaded] = useState(usual);
  const start = valuesOfUsual(loaded);
  const fields = useFields<UsualField>(start, usualErrors);
  const { values } = fields;
  const refused = useRefusedFields(fields);

  const [alert, setAlert] = useState<AlertContent | null>(null);
  const [stale, setStale] = useState(false);
  /** A save of this visit got no answer, so a later "stale" may be the person's own. */
  const [unsure, setUnsure] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  useUnsavedWarning(isChanged(values, start));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current || stale) return;
    fields.dropWaiting();
    setAlert(null);
    refused.clear();
    const body = usualBody(values, loaded.version);
    if (!fields.check() || !body) return;
    busy.current = true;
    setPending(true);
    const result = await api.saveUsualHours(body);
    // Someone else's screen, or none: nothing of this save is shown.
    if (!alive.current) return;

    switch (result.kind) {
      case 'ok':
        toast('Usual hours saved.');
        return void navigate(back, {
          replace: true,
          state: { focus: 'usual' } satisfies HoursCarried,
        });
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
    switch (result.kind) {
      case 'stale':
        return setStale(true);
      case 'unavailable':
        setUnsure(true);
        return setAlert({ tone: 'error', lines: [UNCONFIRMED] });
      case 'rate_limited':
        return setAlert(problemAlert(result));
      case 'invalid':
        if (refused.mark(result.fields, values)) return;
    }
    setAlert(problemAlert({ kind: 'internal', reference: result.reference }));
  }

  async function reloadHours() {
    if (busy.current) return;
    busy.current = true;
    setAlert(null);
    const result = await reload();
    if (!alive.current) return;
    busy.current = false;
    if (
      result.kind === 'forbidden' ||
      result.kind === 'no_profile' ||
      result.kind === 'unauthenticated'
    ) {
      return refuse(result);
    }
    if (result.kind !== 'ok') {
      if ('reference' in result) setAlert({ tone: 'error', lines: loadProblem(result) });
      return;
    }
    setLoaded(result.data.usual);
    fields.load(valuesOfUsual(result.data.usual));
    refused.clear();
    setStale(false);
    heading.current?.focus();
  }

  const bindSelect = (field: UsualField) => {
    const bound = fields.bind(field);
    return {
      ...bound,
      error: refused.errorOf(field, values),
      onChange: (value: string) => bound.onChange({ target: { value } }),
    };
  };

  return (
    <div className="item-form">
      <p className="lead">
        Applies to every day from today, except where a change says otherwise.
      </p>
      {stale && (
        <FormAlert tone="error" lines={[unsure ? NOT_AS_SHOWN : STALE]} autoFocus>
          <Button variant="secondary" small onClick={() => void reloadHours()}>
            Reload
          </Button>
          <p>Reloading replaces what you typed.</p>
        </FormAlert>
      )}
      {alert && <FormAlert {...alert} autoFocus />}

      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        <SelectField {...bindSelect('opensAt')} label="Opening time" options={OPENING_TIMES} />
        <SelectField
          {...bindSelect('closesAt')}
          label="Closing time"
          help="Midnight is the latest."
          options={CLOSING_TIMES}
        />
        <TextField
          {...fields.bind('cleaningGapMinutes')}
          error={refused.errorOf('cleaningGapMinutes', values)}
          label="Cleaning gap in minutes"
          help="Time kept free after each visit, 0 to 120. It may run past closing. It affects new bookings only."
          inputMode="numeric"
          autoComplete="off"
          required
        />
        <div className="summary-box" role="status">
          <p>{usualSummary(values)}</p>
        </div>
        <div className="form-actions">
          <Button type="submit" pending={pending} pendingLabel="Saving..." unavailable={stale}>
            Save
          </Button>
          <Link className={buttonClass({ variant: 'secondary' })} to={back}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
