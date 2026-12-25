// The last step of signing in, confirming and resetting: a temporary session
// reaches the main client only after /api/me succeeds (decision 0003, section 4).

import type { Home } from '../../shared/api.ts';
import { ROLE_HOME } from '../../shared/roles.ts';
import { type Fetch, requestApi } from './api.ts';
import type { AuthSession, TemporaryAuth } from './clients.ts';
import { mapOtherError, newReference, type RequestProblem } from './errors.ts';
import type { SessionController } from './session.ts';

export interface FlowDeps {
  /** A new client that keeps nothing. */
  temporary: () => TemporaryAuth;
  fetch: Fetch;
  session: SessionController;
}

export type FinishResult =
  | { kind: 'signed_in'; home: Home }
  | { kind: 'inactive' }
  | { kind: 'unverified'; email: string }
  /** The account has no profile: the 403 page. */
  | { kind: 'no_profile'; reference: string }
  | Exclude<RequestProblem, { kind: 'captcha_failed' }>;

export async function finishSignIn(
  deps: FlowDeps,
  tempSession: AuthSession,
  email: string,
): Promise<FinishResult> {
  const answer = await requestApi(deps.fetch, '/api/me', tempSession.access_token);
  switch (answer.kind) {
    case 'ok': {
      let error: unknown;
      try {
        error = await deps.session.handOver(tempSession);
      } catch {
        // Storage full or blocked. The flows never reject.
        return { kind: 'error', reference: newReference() };
      }
      if (!error) return { kind: 'signed_in', home: ROLE_HOME[answer.data.role] };
      const problem = mapOtherError(error);
      return problem.kind === 'captcha_failed' ? { kind: 'unavailable' } : problem;
    }
    case 'account_inactive':
      return { kind: 'inactive' };
    case 'email_unverified':
      return { kind: 'unverified', email };
    case 'no_profile':
      return { kind: 'no_profile', reference: answer.reference };
    case 'rate_limited':
    case 'unavailable':
      return { kind: answer.kind };
    default:
      return { kind: 'error', reference: answer.reference };
  }
}

/** Ends a temporary session that will not be used. Failing to do so changes nothing here. */
export async function discard(auth: Pick<TemporaryAuth, 'signOut'>): Promise<void> {
  try {
    await auth.signOut({ scope: 'local' });
  } catch {
    // The session was only in memory, so it is gone with the client.
  }
}

/** The library returns errors, but can throw on the unexpected. */
export function caught<T>(call: Promise<T>): Promise<T | { data: { session: null }; error: unknown }> {
  return call.catch((error: unknown) => ({ data: { session: null }, error }));
}
