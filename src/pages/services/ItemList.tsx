// The list of services or add-ons: filters, table or cards, pages, and switching on and off
// (catalogue screen spec, sections 3 and 5).

import {
  type FormEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { Catalogue, CatalogueAddon, CatalogueService } from '../../../shared/api.ts';
import type { ApiResult } from '../../auth/api.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { Button } from '../../app/components/Button.tsx';
import { buttonClass } from '../../app/components/buttonClass.ts';
import { Dialog } from '../../app/components/Dialog.tsx';
import { EmptyState } from '../../app/components/EmptyState.tsx';
import { SelectField } from '../../app/components/SelectField.tsx';
import { TextField } from '../../app/components/TextField.tsx';
import { useToast } from '../../app/components/toastContext.ts';
import { useAlive } from '../../app/useAlive.ts';
import { useMediaQuery } from '../../app/useMediaQuery.ts';
import {
  countLine,
  type Filters,
  includesNames,
  isFiltered,
  type Kind,
  lengthText,
  NO_FILTERS,
  pageOf,
  priceText,
  readFilters,
  writeFilters,
} from './list.ts';
import type { AccessRefusal } from './ServicesRoute.tsx';
import { refusedSwitch, type SwitchRefusal } from './switching.ts';
import { type Carried, CATEGORY_WORDS, editPath, WORDS } from './words.ts';

type Item = CatalogueService | CatalogueAddon;
const keyOf = (item: Item) => ('slug' in item ? item.slug : item.code);
const isService = (item: Item): item is CatalogueService => 'slug' in item;

/** What the dialog is about: a question before switching off, or a refusal. */
type Asking = { id: number } & (
  | { refusal: null }
  /** `unsure`: an answer was lost on the way here, so the switch may have happened. */
  | { refusal: SwitchRefusal; on: boolean; attempt: number; unsure: boolean }
);

interface Props {
  kind: Kind;
  catalogue: Catalogue;
  heading: RefObject<HTMLHeadingElement | null>;
  put: (kind: Kind, item: Item) => void;
  reload: () => Promise<ApiResult<Catalogue>>;
  refuse: (refusal: AccessRefusal) => void;
}

export function ItemList({ kind, catalogue, heading, put, reload, refuse }: Props) {
  const words = WORDS[kind];
  const { api } = useAuth();
  const toast = useToast();
  const alive = useAlive();
  const navigate = useNavigate();
  const { search, state } = useLocation();
  const wide = useMediaQuery('(min-width: 1024px)');
  const filters = readFilters(new URLSearchParams(search));
  const items: Item[] = kind === 'service' ? catalogue.services : catalogue.addons;
  const shown = pageOf(items, filters);
  const searchBox = useRef<HTMLInputElement>(null);
  const countText = useRef<HTMLParagraphElement>(null);

  // Never copied back from the address while the list is open, or a letter typed while the
  // address catches up would be lost. Back and links open the list afresh.
  const [typed, setTyped] = useState(filters.search);

  const go = (next: Filters) => void navigate({ search: writeFilters(next) }, { replace: true });
  /** A new filter starts at the first page. */
  const apply = (change: Partial<Filters>) =>
    go({ ...filters, search: typed, ...change, page: 1 });

  const searchNow = useEffectEvent(() => apply({}));
  useEffect(() => {
    if (typed.trim() === filters.search.trim()) return;
    const timer = setTimeout(searchNow, 300);
    return () => clearTimeout(timer);
  }, [typed, filters.search]);

  /** Where focus goes once the screen has been redrawn. */
  const [focusOn, setFocusOn] = useState<{ selector: string } | null>(() => {
    const { focusItem } = (state ?? {}) as Carried;
    return focusItem ? { selector: `[data-edit="${focusItem}"]` } : null;
  });
  useEffect(() => {
    if (!focusOn) return;
    const target = document.querySelector<HTMLElement>(focusOn.selector);
    if (target) target.focus();
    else heading.current?.focus();
  }, [focusOn, heading]);

  const [asking, setAsking] = useState<Asking | null>(null);
  /** The switch being waited for. Until it is answered, no other one starts. */
  const [switching, setSwitching] = useState<{ id: number; on: boolean } | null>(null);
  const busy = useRef(false);
  const asked = asking && items.find((item) => item.id === asking.id);
  const attempts = useRef(0);

  async function switchItem(item: Item, on: boolean, unsureBefore = false) {
    if (busy.current) return;
    busy.current = true;
    setSwitching({ id: item.id, on });
    const body = { version: item.version, isActive: on };
    const result = await (kind === 'service'
      ? api.setServiceActive(item.id, body)
      : api.setAddonActive(item.id, body));
    if (!alive.current) return;
    busy.current = false;
    setSwitching(null);

    switch (result.kind) {
      case 'ok':
        put(kind, result.data);
        setAsking(null);
        toast(`${words.Noun} updated.`);
        // The status filter may now hide the row.
        if (filters.status !== 'all' && (filters.status === 'on') !== on) {
          setFocusOn({ selector: '.count:not(:empty), .empty button' });
        }
        return;
      case 'signed_out':
      case 'email_unverified':
        return;
      case 'forbidden':
      case 'no_profile':
      case 'unauthenticated':
        return refuse(result);
      default: {
        const unsure = unsureBefore || result.kind === 'unavailable';
        setAsking({
          id: item.id,
          on,
          unsure,
          attempt: ++attempts.current,
          refusal: refusedSwitch({ kind, name: item.name, on }, result, 'switching', unsure),
        });
      }
    }
  }

  async function act(item: Item, refusal: SwitchRefusal, on: boolean, unsure: boolean) {
    const carried: Carried = { list: search };
    if (refusal.action === 'retry') return switchItem(item, on, unsure);
    if (refusal.action === 'services') return void navigate(WORDS.service.path);
    if (refusal.action === 'length' || refusal.action === 'edit') {
      return void navigate(editPath(kind, keyOf(item)), {
        state: { ...carried, focusLength: refusal.action === 'length' },
      });
    }
    const result = await reload();
    if (!alive.current) return;
    if (result.kind === 'ok') {
      setAsking(null);
      setFocusOn({ selector: `[data-edit="${item.id}"]` });
    } else if (
      result.kind === 'forbidden' ||
      result.kind === 'no_profile' ||
      result.kind === 'unauthenticated'
    ) {
      refuse(result);
    } else if ('reference' in result) {
      setAsking({
        id: item.id,
        on,
        unsure,
        attempt: ++attempts.current,
        // Only the reading failed, not a switch.
        refusal: refusedSwitch({ kind, name: item.name, on }, result, 'reading', unsure),
      });
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    apply({});
  }

  function clear() {
    setTyped('');
    go(NO_FILTERS);
    searchBox.current?.focus();
  }

  function turnTo(page: number) {
    go({ ...filters, page });
    countText.current?.focus();
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={`No ${words.noun}s yet`}
        action={
          <Link className={buttonClass({ small: true })} to={`${words.path}/new`}>
            {words.add}
          </Link>
        }
      >
        Add the first one.
      </EmptyState>
    );
  }

  const badge = (item: Item) => (
    <span className={item.isActive ? 'badge badge-on' : 'badge badge-off'}>
      {item.isActive ? 'On' : 'Off'}
    </span>
  );
  const length = (item: Item) => lengthText(item.durationMinutes, kind);
  const price = (item: Item) => priceText(item.priceCentavos, isService(item) && item.priceIsFrom);
  const included = (item: CatalogueService) =>
    includesNames(item.includedAddonIds, catalogue.addons);

  const actions = (item: Item) => {
    const pending = switching?.id === item.id && !asking;
    return (
      <div className="row-actions">
        <Link
          className={buttonClass({ variant: 'secondary', small: true })}
          to={editPath(kind, keyOf(item))}
          state={{ list: search } satisfies Carried}
          data-edit={item.id}
        >
          Edit<span className="visually-hidden"> {item.name}</span>
        </Link>
        <Button
          variant="secondary"
          small
          pending={pending}
          unavailable={switching !== null}
          onClick={() => {
            if (item.isActive) setAsking({ id: item.id, refusal: null });
            else void switchItem(item, true);
          }}
        >
          {pending
            ? switching.on
              ? 'Switching on...'
              : 'Switching off...'
            : item.isActive
              ? 'Switch off'
              : 'Switch on'}
          <span className="visually-hidden"> {item.name}</span>
        </Button>
      </div>
    );
  };

  const nameAndDescription = (item: Item) => (
    <>
      <span className="item-name">{item.name}</span>
      {item.description && <span className="description">{item.description}</span>}
    </>
  );

  const table = (
    <table className="table">
      <caption className="visually-hidden">{words.list}</caption>
      <thead>
        <tr>
          <th scope="col">{words.Noun}</th>
          <th scope="col">Category</th>
          <th scope="col">{kind === 'service' ? 'Length' : 'Extra time'}</th>
          <th scope="col">Price</th>
          {kind === 'service' && (
            <>
              <th scope="col">Includes</th>
              <th scope="col">Commission</th>
            </>
          )}
          <th scope="col">Status</th>
          <th scope="col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {shown.rows.map((item) => (
          <tr key={item.id}>
            <th scope="row">{nameAndDescription(item)}</th>
            <td>{CATEGORY_WORDS[item.category]}</td>
            <td className="fixed">{length(item)}</td>
            <td className="fixed">{price(item)}</td>
            {isService(item) && (
              <>
                <td>
                  <span className="includes">
                    {included(item)}
                    {item.includesVipRoom && <span className="block">VIP Room</span>}
                    {!included(item) && !item.includesVipRoom && 'None'}
                  </span>
                </td>
                <td>{item.earnsCommission ? 'Yes' : 'No'}</td>
              </>
            )}
            <td>{badge(item)}</td>
            <td>{actions(item)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const cards = (
    <ul className="cards">
      {shown.rows.map((item) => (
        <li key={item.id}>
          <div className="card-head">
            <h2>{item.name}</h2>
            {badge(item)}
          </div>
          <p>
            {price(item)} · {length(item)}
          </p>
          <p>Category: {CATEGORY_WORDS[item.category]}</p>
          {item.description && <p className="description">{item.description}</p>}
          {isService(item) && (
            <>
              <p>
                Includes:{' '}
                {[included(item), item.includesVipRoom && 'VIP Room'].filter(Boolean).join(', ') ||
                  'None'}
              </p>
              <p>Commission: {item.earnsCommission ? 'Yes' : 'No'}</p>
            </>
          )}
          {actions(item)}
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <form className="filters" role="search" onSubmit={submit}>
        <div className="search">
          <TextField
            ref={searchBox}
            label="Search by name"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
        <SelectField
          label="Status"
          value={filters.status}
          options={[
            ['all', 'All'],
            ['on', 'On'],
            ['off', 'Off'],
          ]}
          onChange={(status) => apply({ status: status as Filters['status'] })}
        />
        <SelectField
          label="Category"
          value={filters.category}
          options={[['all', 'All'], ...Object.entries(CATEGORY_WORDS)]}
          onChange={(category) => apply({ category: category as Filters['category'] })}
        />
        {/* With nothing found, the button is in the empty state instead. */}
        {isFiltered(filters) && shown.total > 0 && (
          <Button variant="secondary" small onClick={clear}>
            Clear filters
          </Button>
        )}
      </form>

      {shown.total === 0 ? (
        <EmptyState
          title={`No ${words.noun}s found`}
          action={
            <Button variant="secondary" small onClick={clear}>
              Clear filters
            </Button>
          }
        >
          Try another search or filter.
        </EmptyState>
      ) : null}
      <p className="count" role="status" tabIndex={-1} ref={countText}>
        {shown.total > 0 && countLine(shown, words.noun)}
      </p>
      {shown.total > 0 && (wide ? table : cards)}

      {shown.pages > 1 && (
        <nav className="pager" aria-label="Pages">
          <Button
            variant="secondary"
            small
            unavailable={shown.page === 1}
            onClick={() => turnTo(shown.page - 1)}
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
            onClick={() => turnTo(shown.page + 1)}
          >
            Next
          </Button>
        </nav>
      )}

      {asked &&
        asking &&
        (asking.refusal ? (
          <Dialog
            title={asking.refusal.title}
            message={asking.refusal.message}
            alert
            attempt={asking.attempt}
            onClose={() => setAsking(null)}
          >
            <Button
              small
              pending={switching !== null}
              onClick={() => void act(asked, asking.refusal, asking.on, asking.unsure)}
            >
              {asking.refusal.button}
            </Button>
            <Button variant="secondary" small onClick={() => setAsking(null)}>
              Close
            </Button>
          </Dialog>
        ) : (
          <Dialog
            title={`Switch off ${asked.name}?`}
            message="It cannot be chosen for new visits. Visits already booked keep it. You can switch it on again."
            onClose={() => {
              if (!busy.current) setAsking(null);
            }}
          >
            <Button
              small
              pending={switching !== null}
              pendingLabel="Switching off..."
              onClick={() => void switchItem(asked, false)}
            >
              Switch off
            </Button>
            <Button
              variant="secondary"
              small
              data-focus
              unavailable={switching !== null}
              onClick={() => setAsking(null)}
            >
              Keep {kind === 'service' ? 'service' : 'add-on'}
            </Button>
          </Dialog>
        ))}
    </>
  );
}
