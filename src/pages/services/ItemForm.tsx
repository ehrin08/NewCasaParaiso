// The form for a service or an add-on, new or existing (catalogue screen spec, section 4).

import { type FormEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router';
import type {
  AddonChange,
  Catalogue,
  CatalogueAddon,
  CatalogueField,
  CatalogueService,
  NewAddon,
  NewService,
  ServiceChange,
} from '../../../shared/api.ts';
import { formatPesos } from '../../../shared/catalogue.ts';
import type { ApiResult } from '../../auth/api.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { type AlertContent, problemAlert } from '../../app/alerts.ts';
import { Button } from '../../app/components/Button.tsx';
import { buttonClass } from '../../app/components/buttonClass.ts';
import { Checkbox, Choice, ChoiceGroup } from '../../app/components/Choice.tsx';
import { Dialog } from '../../app/components/Dialog.tsx';
import { FormAlert } from '../../app/components/FormAlert.tsx';
import { TextArea } from '../../app/components/TextArea.tsx';
import { TextField } from '../../app/components/TextField.tsx';
import { useToast } from '../../app/components/toastContext.ts';
import { useAlive } from '../../app/useAlive.ts';
import { useFields } from '../../app/useFields.ts';
import { useUnsavedWarning } from '../../app/useUnsavedWarning.ts';
import {
  asksAboutZero,
  blankValues,
  checkForm,
  type FieldMessages,
  type FormMode,
  type FormValues,
  includable,
  isChanged,
  readIds,
  refusalErrors,
  valuesOfAddon,
  valuesOfService,
  writeIds,
} from './form.ts';
import type { Kind } from './list.ts';
import { type AccessRefusal, loadProblem } from './ServicesRoute.tsx';
import { STALE } from './switching.ts';
import { type Carried, CATEGORY_WORDS, WORDS } from './words.ts';

type Item = CatalogueService | CatalogueAddon;

const UNCONFIRMED =
  'We could not confirm that this was saved. Check your connection, then try again.';

const valuesOf = (item: Item | null): FormValues =>
  !item ? blankValues() : 'slug' in item ? valuesOfService(item) : valuesOfAddon(item);

interface Props {
  kind: Kind;
  /** null: a new one. */
  item: Item | null;
  addons: CatalogueAddon[];
  heading: RefObject<HTMLHeadingElement | null>;
  reload: () => Promise<ApiResult<Catalogue>>;
  refuse: (refusal: AccessRefusal) => void;
}

export function ItemForm({ kind, item, addons, heading, reload, refuse }: Props) {
  const words = WORDS[kind];
  const { api } = useAuth();
  const toast = useToast();
  const alive = useAlive();
  const navigate = useNavigate();
  const carried = (useLocation().state ?? {}) as Carried;
  const back = words.path + (carried.list ?? '');

  // What was loaded. The catalogue may be read again while this form is open.
  const [loaded, setLoaded] = useState(item);
  const [start, setStart] = useState(() => valuesOf(item));
  const form: FormMode = loaded
    ? { kind, mode: 'edit', active: loaded.isActive, version: loaded.version }
    : { kind, mode: 'add' };
  const fields = useFields<CatalogueField>(start, (values) => {
    const checked = checkForm(values, form);
    return checked.ok ? {} : checked.errors;
  });
  const { values } = fields;

  /** What the server refused, shown for as long as that value is unchanged. */
  const [refusedValues, setRefusedValues] = useState<
    Partial<Record<CatalogueField, { message: string; value: string }>>
  >({});
  const [alert, setAlert] = useState<AlertContent | null>(null);
  const [stale, setStale] = useState(false);
  const [askingZero, setAskingZero] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  useUnsavedWarning(isChanged(values, start));

  const { focusLength } = carried;
  const focus = useRef(fields.focus);
  useEffect(() => {
    if (focusLength) focus.current('durationMinutes');
  }, [focusLength]);

  const errorOf = (field: CatalogueField) => {
    const refusal = refusedValues[field];
    return fields.errors[field] ?? (refusal?.value === values[field] ? refusal.message : null);
  };
  const bind = (field: CatalogueField, checking = true) => ({
    ...fields.bind(field, checking),
    error: errorOf(field),
  });
  /** For a tick box or radio button, which has no value to type. */
  const group = (field: CatalogueField) => fields.bind(field, false).ref;

  function refusedFields(found: FieldMessages, reference: string) {
    // In screen order. A field that is not on the screen cannot be marked.
    const onScreen = (Object.keys(start) as CatalogueField[]).filter(
      (field) => found[field] && shows(field),
    );
    if (!onScreen.length) return setAlert(problemAlert({ kind: 'internal', reference }));
    flushSync(() =>
      setRefusedValues(
        Object.fromEntries(
          onScreen.map((field) => [field, { message: found[field]!, value: values[field] }]),
        ),
      ),
    );
    fields.focus(onScreen[0]!);
  }

  async function send() {
    const checked = checkForm(values, form);
    if (!checked.ok || busy.current) return;
    busy.current = true;
    setPending(true);
    const body = checked.body;
    const result = await (kind === 'service'
      ? loaded
        ? api.changeService(loaded.id, body as ServiceChange)
        : api.addService(body as NewService)
      : loaded
        ? api.changeAddon(loaded.id, body as AddonChange)
        : api.addAddon(body as NewAddon));
    // Someone else's screen, or none: nothing of this save is shown.
    if (!alive.current) return;

    switch (result.kind) {
      case 'ok': {
        toast(`${words.Noun} ${loaded ? 'updated' : 'created'}.`);
        // A new item starts off: the list opens searched for it, to be switched on.
        const to = loaded
          ? back
          : `${words.path}?${new URLSearchParams({ search: result.data.name })}`;
        return void navigate(to, {
          replace: true,
          state: { focusItem: result.data.id } satisfies Carried,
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
    switch (result.kind) {
      case 'stale':
        return setStale(true);
      case 'unavailable':
        return setAlert({ tone: 'error', lines: [UNCONFIRMED] });
      case 'rate_limited':
        return setAlert(problemAlert(result));
      case 'internal':
      case 'not_found':
        return setAlert(problemAlert({ kind: 'internal', reference: result.reference }));
      default:
        return refusedFields(refusalErrors(result, kind), result.reference);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current || stale) return;
    fields.dropWaiting();
    setAlert(null);
    setRefusedValues({});
    if (!fields.check()) return;
    if (asksAboutZero(values, start)) setAskingZero(true);
    else void send();
  }

  function changePrice() {
    flushSync(() => setAskingZero(false));
    fields.focus('priceCentavos');
  }

  async function reloadItem() {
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
    const list: Item[] = kind === 'service' ? result.data.services : result.data.addons;
    const fresh = list.find((one) => one.id === loaded?.id);
    // Gone: the screen shows 404.
    if (!fresh) return;
    setLoaded(fresh);
    setStart(valuesOf(fresh));
    fields.load(valuesOf(fresh));
    setRefusedValues({});
    setStale(false);
    heading.current?.focus();
  }

  function chooseCategory(category: string) {
    if (category === values.category) return;
    // What belongs to one category is cleared.
    fields.update({ category, priceIsFrom: '', includedAddonIds: '', includesVipRoom: '' });
  }

  const category = values.category;
  const massageService = kind === 'service' && category === 'massage';
  const nailService = kind === 'service' && category === 'nails';
  const shows = (field: CatalogueField) => {
    if (field === 'category') return !loaded;
    if (field === 'priceIsFrom') return nailService;
    if (field === 'includedAddonIds' || field === 'includesVipRoom') return massageService;
    return true;
  };

  const ticked = readIds(values.includedAddonIds);
  const choices = massageService
    ? includable(addons, loaded && 'includedAddonIds' in loaded ? loaded.includedAddonIds : [])
    : [];
  /** Focus goes to the first ticked box, which is the one to untick. */
  const firstBox = choices.find((choice) => ticked.includes(choice.id)) ?? choices[0];
  const includedError = errorOf('includedAddonIds');

  return (
    <div className="item-form">
      {loaded && (
        <p className="item-status">
          Status: {loaded.isActive ? 'On' : 'Off'}. <span>Switch it on or off from the list.</span>
        </p>
      )}
      {loaded && 'code' in loaded && loaded.code === 'vip-room' && (
        <p>Not offered with services that include the VIP Room.</p>
      )}
      {stale && (
        <FormAlert tone="error" lines={[STALE]} autoFocus>
          <Button variant="secondary" small onClick={() => void reloadItem()}>
            Reload
          </Button>
          <p>Reloading replaces what you typed.</p>
        </FormAlert>
      )}
      {alert && <FormAlert {...alert} autoFocus />}

      <form className="stack" noValidate onSubmit={submit}>
        {loaded ? (
          <p>Category: {CATEGORY_WORDS[loaded.category]}</p>
        ) : (
          <ChoiceGroup
            legend="Category"
            help="This cannot be changed later."
            error={errorOf('category')}
          >
            {Object.entries(CATEGORY_WORDS).map(([value, label], index) => (
              <Choice
                key={value}
                type="radio"
                name="category"
                label={label}
                value={value}
                required
                ref={index === 0 ? group('category') : undefined}
                checked={category === value}
                onChange={() => chooseCategory(value)}
              />
            ))}
          </ChoiceGroup>
        )}
        <TextField {...bind('name')} label="Name" autoComplete="off" required />
        <TextArea {...bind('description')} label="Description (optional)" autoComplete="off" rows={4} />
        <TextField
          {...bind('priceCentavos')}
          label="Price in pesos"
          help="For example 649 or 649.50."
          lead={formatPesos(0).charAt(0)}
          inputMode="decimal"
          autoComplete="off"
          required
        />
        {nailService && (
          <Checkbox
            label="Price is from"
            help="Staff type the final price when the visit is finished."
            error={errorOf('priceIsFrom')}
            ref={group('priceIsFrom')}
            checked={values.priceIsFrom === 'on'}
            onChange={(event) => fields.update({ priceIsFrom: event.target.checked ? 'on' : '' })}
          />
        )}
        <TextField
          {...bind('durationMinutes')}
          label={kind === 'service' ? 'Length in minutes' : 'Extra minutes'}
          help={
            kind === 'service'
              ? '15 to 480. Leave empty only while the service is off.'
              : '0 to 480. Use 0 if it adds no time. Leave empty only while the add-on is off.'
          }
          inputMode="numeric"
          autoComplete="off"
        />
        {massageService && (
          <>
            <ChoiceGroup
              legend="Included add-ons"
              help="Included in the price. They add no time."
              error={includedError}
            >
              {choices.map((choice) => (
                <Choice
                  key={choice.id}
                  type="checkbox"
                  label={choice.label}
                  ref={choice === firstBox ? group('includedAddonIds') : undefined}
                  checked={ticked.includes(choice.id)}
                  onChange={(event) =>
                    fields.update({
                      includedAddonIds: writeIds(
                        event.target.checked
                          ? [...ticked, choice.id]
                          : ticked.filter((id) => id !== choice.id),
                      ),
                    })
                  }
                />
              ))}
              {!choices.length && <p>No add-ons can be included yet.</p>}
            </ChoiceGroup>
            <Checkbox
              label="Includes VIP Room"
              help="Reserves the VIP Room. The VIP Room add-on is not offered with this service."
              error={errorOf('includesVipRoom')}
              ref={group('includesVipRoom')}
              checked={values.includesVipRoom === 'on'}
              onChange={(event) =>
                fields.update({ includesVipRoom: event.target.checked ? 'on' : '' })
              }
            />
          </>
        )}
        {kind === 'service' && category && (
          <p>
            Commission:{' '}
            {massageService
              ? 'Earns commission. All massage services do.'
              : 'No commission. Nail services earn none.'}
          </p>
        )}
        <div className="form-actions">
          <Button type="submit" pending={pending} pendingLabel="Saving..." unavailable={stale}>
            Save
          </Button>
          <Link className={buttonClass({ variant: 'secondary' })} to={back}>
            Cancel
          </Link>
        </div>
      </form>

      {askingZero && (
        <Dialog title={`Save with a price of ${formatPesos(0)}?`} onClose={changePrice}>
          <Button
            small
            onClick={() => {
              setAskingZero(false);
              void send();
            }}
          >
            Save at {formatPesos(0)}
          </Button>
          <Button variant="secondary" small data-focus onClick={changePrice}>
            Change price
          </Button>
        </Dialog>
      )}
    </div>
  );
}
