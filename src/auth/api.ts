// Our API client, and the "API answer to app behaviour" table
// (decision 0003, sections 3 and 4).

import type {
  ActiveChange,
  AddonChange,
  Catalogue,
  CatalogueAddon,
  CatalogueField,
  CatalogueService,
  CommonErrorCode,
  DatedChange,
  Home,
  HomeResponse,
  HoursField,
  MeResponse,
  NewAddon,
  NewDatedChange,
  NewService,
  OpeningDay,
  OpeningDays,
  OpeningHours,
  PartClosureCheck,
  ServiceChange,
  UsualHoursChange,
} from '../../shared/api.ts';
import { ROLE_HOME } from '../../shared/roles.ts';
import { newReference } from './errors.ts';
import type { SessionController, TokenResult } from './session.ts';

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

// One object type per kind, so that handling a kind removes it from the union.
type Refused<Kind> = Kind extends CommonErrorCode ? { kind: Kind; reference: string } : never;

/** An answer as the server gave it, before the app reacts to it. */
export type RawAnswer<T> = { kind: 'ok'; data: T } | Refused<CommonErrorCode>;

/** What a screen receives. Each `reference` is for the error page or alert. */
export type ApiResult<T> =
  | { kind: 'ok'; data: T }
  /** 401 page. */
  | { kind: 'unauthenticated'; reference: string }
  /** The session was cleared: Sign in, with the notice for `reason`. */
  | { kind: 'signed_out'; reason: 'ended' | 'inactive' | 'inactivity' }
  /** The session was cleared: Check your email. */
  | { kind: 'email_unverified'; email: string }
  /** 403 page with "Sign out". */
  | { kind: 'no_profile'; reference: string }
  /** 403 page, still signed in. */
  | { kind: 'forbidden'; reference: string }
  | { kind: 'not_found'; reference: string }
  | { kind: 'rate_limited'; reference: string }
  | { kind: 'internal'; reference: string }
  | { kind: 'unavailable'; reference: string };

/** Why a save was refused. Only requests that write get these (decision 0004, section 10). */
export type SaveRefusal =
  | { kind: 'invalid'; fields: Partial<Record<CatalogueField, string>>; reference: string }
  | { kind: 'name_taken' | 'stale' | 'length_missing'; reference: string }
  | { kind: 'addon_in_use' | 'addon_unavailable'; names: string[]; reference: string };

export type SaveResult<T> = ApiResult<T> | SaveRefusal;

/** The same for opening hours (decision 0005, section 7). */
export type HoursRefusal =
  | { kind: 'invalid'; fields: Partial<Record<HoursField, string>>; reference: string }
  | { kind: 'stale' | 'out_of_date' | 'hours_overlap' | 'already_added'; reference: string };

export type HoursResult = ApiResult<OpeningHours> | HoursRefusal;

export interface PartClosureQuestion {
  from: string;
  /** null: until further notice. */
  to: string | null;
  start: string;
  end: string;
}

export interface ApiClient {
  getMe(): Promise<ApiResult<MeResponse>>;
  getHome(home: Home): Promise<ApiResult<HomeResponse>>;
  getCatalogue(): Promise<ApiResult<Catalogue>>;
  addService(body: NewService): Promise<SaveResult<CatalogueService>>;
  changeService(id: number, body: ServiceChange): Promise<SaveResult<CatalogueService>>;
  setServiceActive(id: number, body: ActiveChange): Promise<SaveResult<CatalogueService>>;
  addAddon(body: NewAddon): Promise<SaveResult<CatalogueAddon>>;
  changeAddon(id: number, body: AddonChange): Promise<SaveResult<CatalogueAddon>>;
  setAddonActive(id: number, body: ActiveChange): Promise<SaveResult<CatalogueAddon>>;
  getOpeningHours(): Promise<ApiResult<OpeningHours>>;
  /** `month` as "2027-01". */
  getOpeningDays(month: string): Promise<ApiResult<OpeningDays>>;
  checkPartClosure(question: PartClosureQuestion): Promise<ApiResult<PartClosureCheck>>;
  saveUsualHours(body: UsualHoursChange): Promise<HoursResult>;
  addDatedChange(body: NewDatedChange): Promise<HoursResult>;
  endDatedChange(id: number): Promise<HoursResult>;
  removeDatedChange(id: number): Promise<HoursResult>;
}

const isPerson = (body: unknown): body is MeResponse => {
  const b = body as Partial<MeResponse> | null;
  return typeof b?.name === 'string' && typeof b.role === 'string' && Object.hasOwn(ROLE_HOME, b.role);
};

type Shape = Record<string, unknown>;
const isObject = (value: unknown): value is Shape => typeof value === 'object' && value !== null;

const isItem = (value: unknown): value is Shape =>
  isObject(value) &&
  typeof value.id === 'number' &&
  typeof value.version === 'number' &&
  typeof value.name === 'string' &&
  typeof value.priceCentavos === 'number' &&
  typeof value.isActive === 'boolean' &&
  (value.category === 'massage' || value.category === 'nails') &&
  (value.durationMinutes === null || typeof value.durationMinutes === 'number');

const isService = (body: unknown): boolean =>
  isItem(body) && typeof body.slug === 'string' && Array.isArray(body.includedAddonIds);

const isAddon = (body: unknown): boolean => isItem(body) && typeof body.code === 'string';

const isCatalogue = (body: unknown): boolean =>
  isObject(body) &&
  Array.isArray(body.services) &&
  body.services.every(isService) &&
  Array.isArray(body.addons) &&
  body.addons.every(isAddon);

const isText = (value: unknown): value is string => typeof value === 'string';
const isTextOrNull = (value: unknown) => value === null || isText(value);

const isChange = (value: unknown): value is DatedChange & Shape =>
  isObject(value) &&
  typeof value.id === 'number' &&
  (value.type === 'closed' || value.type === 'special_hours' || value.type === 'partial_closure') &&
  isText(value.startsOn) &&
  isTextOrNull(value.endsOn) &&
  isTextOrNull(value.startTime) &&
  isTextOrNull(value.endTime) &&
  isText(value.reason) &&
  (value.action === null || value.action === 'end' || value.action === 'remove');

const isHours = (body: unknown): boolean =>
  isObject(body) &&
  isText(body.today) &&
  isText(body.lastDate) &&
  isObject(body.usual) &&
  typeof body.usual.version === 'number' &&
  isText(body.usual.opensAt) &&
  isText(body.usual.closesAt) &&
  typeof body.usual.cleaningGapMinutes === 'number' &&
  Array.isArray(body.changes) &&
  body.changes.every(isChange);

const isDay = (value: unknown): value is OpeningDay & Shape =>
  isObject(value) &&
  isText(value.date) &&
  (value.state === 'open' ||
    value.state === 'special' ||
    value.state === 'part_closed' ||
    value.state === 'closed') &&
  Array.isArray(value.open) &&
  value.open.every((range) => isObject(range) && isText(range.from) && isText(range.to)) &&
  Array.isArray(value.reasons) &&
  value.reasons.every(isText);

const isDays = (body: unknown): boolean =>
  isObject(body) && isText(body.today) && Array.isArray(body.days) && body.days.every(isDay);

const isPartClosure = (body: unknown): boolean =>
  isObject(body) && typeof body.closesOpenTime === 'boolean';

function kindFor(status: number, code: unknown) {
  if (status === 401) return 'unauthenticated';
  if (status === 403) {
    return code === 'account_inactive' || code === 'email_unverified' || code === 'no_profile'
      ? code
      : 'forbidden';
  }
  if (status === 404) return 'not_found';
  if (status === 429) return 'rate_limited';
  if (status > 500) return 'unavailable';
  return 'internal';
}

/** Reads the refusal of one kind of save, or null when the answer is not one it knows. */
type Refusal<R> = (status: number, error: Shape, reference: string) => R | null;

function catalogueRefusal(status: number, error: Shape, reference: string): SaveRefusal | null {
  const { code, fields, names } = error;
  if (status === 422 && code === 'invalid' && isObject(fields)) {
    return { kind: code, fields: fields as Partial<Record<CatalogueField, string>>, reference };
  }
  if (status !== 409) return null;
  if (code === 'name_taken' || code === 'stale' || code === 'length_missing') {
    return { kind: code, reference };
  }
  if (
    (code === 'addon_in_use' || code === 'addon_unavailable') &&
    Array.isArray(names) &&
    names.every((name) => typeof name === 'string')
  ) {
    return { kind: code, names, reference };
  }
  return null;
}

function hoursRefusal(status: number, error: Shape, reference: string): HoursRefusal | null {
  const { code, fields } = error;
  if (status === 422 && code === 'invalid' && isObject(fields)) {
    return { kind: code, fields: fields as Partial<Record<HoursField, string>>, reference };
  }
  if (status !== 409) return null;
  if (
    code === 'stale' ||
    code === 'out_of_date' ||
    code === 'hours_overlap' ||
    code === 'already_added'
  ) {
    return { kind: code, reference };
  }
  return null;
}

interface Request<R = never> {
  method: 'GET' | 'POST' | 'PUT';
  path: string;
  body?: unknown;
  /** Checks the shape of a successful answer. */
  read: (body: unknown) => boolean;
  /** Only for requests that write. */
  refusal?: Refusal<R>;
}

async function exchange<T, R = never>(
  fetch: Fetch,
  { method, path, body, read, refusal }: Request<R>,
  token: string,
): Promise<RawAnswer<T> | R> {
  const writes = method !== 'GET';
  let response: Response;
  try {
    response = await fetch(path, {
      headers: {
        Authorization: `Bearer ${token}`,
        ...(writes && { 'Content-Type': 'application/json' }),
      },
      ...(writes && { method, body: JSON.stringify(body) }),
    });
  } catch {
    return { kind: 'unavailable', reference: newReference() };
  }
  const answer: unknown = await response.json().catch(() => null);
  if (response.status === 200 || (writes && response.status === 201)) {
    if (read(answer)) return { kind: 'ok', data: answer as T };
    // A save may have happened, and its answer was lost on the way.
    return { kind: writes ? 'unavailable' : 'internal', reference: newReference() };
  }
  const error = (isObject(answer) && isObject(answer.error) ? answer.error : {}) as Shape;
  const reference =
    typeof error.reference === 'string'
      ? error.reference
      : (response.headers.get('X-Reference-Code') ?? newReference());
  const refused = refusal?.(response.status, error, reference);
  return refused ?? { kind: kindFor(response.status, error.code), reference };
}

/** One request with one token. Also used with a temporary session's token. */
export function requestApi<T extends MeResponse>(
  fetch: Fetch,
  path: string,
  token: string,
): Promise<RawAnswer<T>> {
  // A read is never refused as a save is.
  return exchange<T>(fetch, { method: 'GET', path, read: isPerson }, token);
}

export function createApiClient(deps: { fetch: Fetch; session: SessionController }): ApiClient {
  const { fetch, session } = deps;

  /** The result when there is no token to send. */
  function withoutToken<T>(token: Exclude<TokenResult, { kind: 'token' }>): ApiResult<T> {
    if (token.kind === 'none') return { kind: 'unauthenticated', reference: newReference() };
    if (token.kind === 'signed_out') return token;
    return { kind: token.kind, reference: newReference() };
  }

  /**
   * The person who asked is no longer the one signed in here, so the answer must not
   * end anything. Their screen is gone or going: it shows the loading screen meanwhile.
   */
  async function late<T>(): Promise<ApiResult<T>> {
    await session.check();
    return { kind: 'signed_out', reason: 'ended' };
  }

  async function send<T, R = never>(request: Request<R>): Promise<ApiResult<T> | R> {
    // Who this tab shows now, read before anything can change it.
    const shown = session.getState();
    let token = await session.getToken();
    if (token.kind !== 'token') return withoutToken(token);
    // Another tab signed someone else in: what was typed here must not go out as theirs.
    if (shown.status === 'signed_in' && shown.userId !== token.userId) return late();
    const asker = token.userId;
    let answer = await exchange<T, R>(fetch, request, token.token);

    // A refusal of a save is never one of these four kinds of answer.
    const kindOf = () => (answer as { kind: string }).kind;

    if (kindOf() === 'unauthenticated') {
      // Once only.
      token = await session.refresh();
      if (token.kind !== 'token') return withoutToken(token);
      // Another person's token must not repeat this request.
      if (token.userId !== asker) return late();
      answer = await exchange<T, R>(fetch, request, token.token);
      if (kindOf() === 'unauthenticated') {
        if (!session.holds(asker)) return late();
        await session.end('ended');
        return { kind: 'signed_out', reason: 'ended' };
      }
    }
    if (kindOf() === 'account_inactive') {
      if (!session.holds(asker)) return late();
      await session.end('inactive');
      return { kind: 'signed_out', reason: 'inactive' };
    }
    if (kindOf() === 'email_unverified') {
      if (!session.holds(asker)) return late();
      await session.end(null, token.email);
      return { kind: 'email_unverified', email: token.email };
    }
    // The kinds that are not an ApiResult have been turned into one above.
    return answer as ApiResult<T> | R;
  }

  function get<T>(path: string, read: Request['read']) {
    return send<T>({ method: 'GET', path, read });
  }
  const save =
    <T>(method: 'POST' | 'PUT', read: Request['read']) =>
    (path: string, body: unknown): Promise<SaveResult<T>> =>
      send<T, SaveRefusal>({ method, path, body, read, refusal: catalogueRefusal });
  const saveHours = (method: 'POST' | 'PUT', path: string, body: unknown): Promise<HoursResult> =>
    send<OpeningHours, HoursRefusal>({ method, path, body, read: isHours, refusal: hoursRefusal });
  const addService = save<CatalogueService>('POST', isService);
  const putService = save<CatalogueService>('PUT', isService);
  const addAddon = save<CatalogueAddon>('POST', isAddon);
  const putAddon = save<CatalogueAddon>('PUT', isAddon);

  return {
    getMe: () => get<MeResponse>('/api/me', isPerson),
    getHome: (home) => get<HomeResponse>(`/api/home/${home}`, isPerson),
    getCatalogue: () => get<Catalogue>('/api/admin/catalogue', isCatalogue),
    addService: (body) => addService('/api/admin/services', body),
    changeService: (id, body) => putService(`/api/admin/services/${id}`, body),
    setServiceActive: (id, body) => putService(`/api/admin/services/${id}/active`, body),
    addAddon: (body) => addAddon('/api/admin/addons', body),
    changeAddon: (id, body) => putAddon(`/api/admin/addons/${id}`, body),
    setAddonActive: (id, body) => putAddon(`/api/admin/addons/${id}/active`, body),
    getOpeningHours: () => get<OpeningHours>('/api/admin/hours', isHours),
    getOpeningDays: (month) =>
      get<OpeningDays>(`/api/admin/hours/days?${new URLSearchParams({ month })}`, isDays),
    checkPartClosure: ({ from, to, start, end }) =>
      get<PartClosureCheck>(
        `/api/admin/hours/part-closure?${new URLSearchParams({ from, ...(to && { to }), start, end })}`,
        isPartClosure,
      ),
    saveUsualHours: (body) => saveHours('PUT', '/api/admin/hours/usual', body),
    addDatedChange: (body) => saveHours('POST', '/api/admin/hours/changes', body),
    endDatedChange: (id) => saveHours('POST', `/api/admin/hours/changes/${id}/end`, {}),
    removeDatedChange: (id) => saveHours('POST', `/api/admin/hours/changes/${id}/remove`, {}),
  };
}
