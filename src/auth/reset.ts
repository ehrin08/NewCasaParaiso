// "Set a new password" (decision 0003, section 5). The link is used when Save is
// pressed. If saving then fails, the temporary session stays in memory for another try.
// Depends on Supabase behaviour not yet tried for real (section 14, item 6).

import type { AuthSession, TemporaryAuth } from './clients.ts';
import { errorParts, mapOtherError } from './errors.ts';
import { caught, discard, type FinishResult, finishSignIn, type FlowDeps } from './finish-sign-in.ts';

export type ResetResult =
  | FinishResult
  | { kind: 'link_invalid' }
  /** On the password field. */
  | { kind: 'same_password' }
  | { kind: 'password_rejected' };

export interface PasswordReset {
  save(input: { password: string }): Promise<ResetResult>;
}

/** One per opened link. Keep it for as long as the form is shown. */
export function createPasswordReset(deps: FlowDeps, tokenHash: string): PasswordReset {
  let held: { auth: TemporaryAuth; session: AuthSession; email: string } | null = null;
  let saved = false;
  let saving: Promise<ResetResult> | null = null;

  async function attempt(password: string): Promise<ResetResult> {
    deps.session.dismissNotice();

    if (!held) {
      const auth = deps.temporary();
      const { data, error } = await caught(
        auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' }),
      );
      if (errorParts(error).code === 'otp_expired') return { kind: 'link_invalid' };
      if (error || !data.session) return problem(error);
      held = { auth, session: data.session, email: data.session.user.email ?? '' };
    }
    const { auth, email } = held;

    const { error } = await caught(auth.updateUser({ password }));
    if (error) {
      const { name, code } = errorParts(error);
      if (code === 'same_password') {
        // After a save that did go through, this is just the second press.
        if (!saved) return { kind: 'same_password' };
      } else if (code === 'weak_password' || code === 'validation_failed') {
        return { kind: 'password_rejected' };
      } else if (name === 'AuthSessionMissingError' || code === 'refresh_token_not_found') {
        held = null;
        return { kind: 'link_invalid' };
      } else {
        return problem(error);
      }
    }
    saved = true;

    // The library may have refreshed the tokens since the link was used.
    const current = (await caught(auth.getSession())).data.session ?? held.session;
    const result = await finishSignIn(deps, current, email);
    // Final answers: this temporary session will never be used.
    if (result.kind === 'inactive' || result.kind === 'no_profile' || result.kind === 'unverified') {
      held = null;
      await discard(auth);
      if (result.kind === 'inactive') await deps.session.end('inactive');
    }
    return result;
  }

  function problem(error: unknown): ResetResult {
    const mapped = mapOtherError(error);
    // No CAPTCHA on this form.
    return mapped.kind === 'captcha_failed' ? { kind: 'unavailable' } : mapped;
  }

  return {
    save({ password }) {
      saving ??= attempt(password).finally(() => {
        saving = null;
      });
      return saving;
    },
  };
}
