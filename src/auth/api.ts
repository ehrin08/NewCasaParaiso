// Our API client, and the "API answer to app behaviour" table
// (decision 0003, sections 3 and 4).

import type { CommonErrorCode, Home, HomeResponse, MeResponse } from '../../shared/api.ts';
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

export interface ApiClient {
  getMe(): Promise<ApiResult<MeResponse>>;
  getHome(home: Home): Promise<ApiResult<HomeResponse>>;
}

const isPerson = (body: unknown): body is MeResponse => {
  const b = body as Partial<MeResponse> | null;
  return typeof b?.name === 'string' && typeof b.role === 'string' && Object.hasOwn(ROLE_HOME, b.role);
};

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

/** One request with one token. Also used with a temporary session's token. */
export async function requestApi<T extends MeResponse>(
  fetch: Fetch,
  path: string,
  token: string,
): Promise<RawAnswer<T>> {
  let response: Response;
  try {
    response = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    return { kind: 'unavailable', reference: newReference() };
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.status === 200) {
    return isPerson(body)
      ? { kind: 'ok', data: body as T }
      : { kind: 'internal', reference: newReference() };
  }
  const error = (body as { error?: { code?: unknown; reference?: unknown } } | null)?.error;
  const reference =
    typeof error?.reference === 'string'
      ? error.reference
      : (response.headers.get('X-Reference-Code') ?? newReference());
  return { kind: kindFor(response.status, error?.code), reference };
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

  async function get<T extends MeResponse>(path: string): Promise<ApiResult<T>> {
    let token = await session.getToken();
    if (token.kind !== 'token') return withoutToken(token);
    const asker = token.userId;
    let answer = await requestApi<T>(fetch, path, token.token);

    if (answer.kind === 'unauthenticated') {
      // Once only.
      token = await session.refresh();
      if (token.kind !== 'token') return withoutToken(token);
      // Another person's token must not repeat this request.
      if (token.userId !== asker) return late();
      answer = await requestApi<T>(fetch, path, token.token);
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

  return {
    getMe: () => get<MeResponse>('/api/me'),
    getHome: (home) => get<HomeResponse>(`/api/home/${home}`),
  };
}
