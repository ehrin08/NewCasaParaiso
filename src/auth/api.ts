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
  Home,
  HomeResponse,
  MeResponse,
  NewAddon,
  NewService,
  ServiceChange,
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

/** The refusal of a save, or null when the answer is not one we know. */
function refusalFor(status: number, error: Shape, reference: string): SaveRefusal | null {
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

interface Request {
  method: 'GET' | 'POST' | 'PUT';
  path: string;
  body?: unknown;
  /** Checks the shape of a successful answer. */
  read: (body: unknown) => boolean;
}

async function exchange<T>(
  fetch: Fetch,
  { method, path, body, read }: Request,
  token: string,
): Promise<RawAnswer<T> | SaveRefusal> {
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
  const refusal = writes ? refusalFor(response.status, error, reference) : null;
  return refusal ?? { kind: kindFor(response.status, error.code), reference };
}

/** One request with one token. Also used with a temporary session's token. */
export function requestApi<T extends MeResponse>(
  fetch: Fetch,
  path: string,
  token: string,
): Promise<RawAnswer<T>> {
  // A read is never refused as a save is.
  return exchange<T>(fetch, { method: 'GET', path, read: isPerson }, token) as Promise<
    RawAnswer<T>
  >;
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

  async function send<T>(request: Request): Promise<SaveResult<T>> {
    // Who this tab shows now, read before anything can change it.
    const shown = session.getState();
    let token = await session.getToken();
    if (token.kind !== 'token') return withoutToken(token);
    // Another tab signed someone else in: what was typed here must not go out as theirs.
    if (shown.status === 'signed_in' && shown.userId !== token.userId) return late();
    const asker = token.userId;
    let answer = await exchange<T>(fetch, request, token.token);

    if (answer.kind === 'unauthenticated') {
      // Once only.
      token = await session.refresh();
      if (token.kind !== 'token') return withoutToken(token);
      // Another person's token must not repeat this request.
      if (token.userId !== asker) return late();
      answer = await exchange<T>(fetch, request, token.token);
      if (answer.kind === 'unauthenticated') {
        if (!session.holds(asker)) return late();
        await session.end('ended');
        return { kind: 'signed_out', reason: 'ended' };
      }
    }
    if (answer.kind === 'account_inactive') {
      if (!session.holds(asker)) return late();
      await session.end('inactive');
      return { kind: 'signed_out', reason: 'inactive' };
    }
    if (answer.kind === 'email_unverified') {
      if (!session.holds(asker)) return late();
      await session.end(null, token.email);
      return { kind: 'email_unverified', email: token.email };
    }
    return answer;
  }

  function get<T>(path: string, read: Request['read']) {
    return send<T>({ method: 'GET', path, read }) as Promise<ApiResult<T>>;
  }
  const save =
    <T>(method: 'POST' | 'PUT', read: Request['read']) =>
    (path: string, body: unknown) =>
      send<T>({ method, path, body, read });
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
  };
}
