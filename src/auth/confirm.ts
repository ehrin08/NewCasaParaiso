// "Confirm your email" (decision 0003, sections 5 and 7). The link is used only after
// the typed password is proven right, so a stranger's password cannot survive.
// Depends on Supabase behaviour not yet tried for real (section 14, items 4 and 5).

import { type SignInInput, type SignInResult, signInTemporary } from './actions.ts';
import type { AuthSession } from './clients.ts';
import { errorParts, mapSignInError } from './errors.ts';
import { caught, discard, finishSignIn, type FlowDeps } from './finish-sign-in.ts';
import { normalizeEmail } from './validation.ts';

export interface ConfirmInput extends SignInInput {
  /** From readLinkToken(window, 'confirm'). */
  token: string;
}

export type ConfirmResult =
  | SignInResult
  /** Expired, used or someone else's: "Link not valid". */
  | { kind: 'link_invalid' };

export async function confirmEmail(deps: FlowDeps, input: ConfirmInput): Promise<ConfirmResult> {
  deps.session.dismissNotice();
  const auth = deps.temporary();
  const email = normalizeEmail(input.email);

  // Step 1: the password. A wrong one ends here, with the link unused.
  const step = await signInTemporary(auth, { ...input, email });
  let session: AuthSession;
  if (step.kind === 'session') {
    // Already verified: an ordinary sign-in.
    session = step.session;
  } else if (step.kind === 'email_not_confirmed') {
    // Step 2: the link, tied to the typed email.
    const { data, error } = await caught(
      auth.verifyOtp({ email, token: input.token, type: 'email' }),
    );
    if (errorParts(error).code === 'otp_expired') return { kind: 'link_invalid' };
    if (error || !data.session) {
      const problem = mapSignInError(error);
      return problem.kind === 'email_not_confirmed' ? { kind: 'unverified', email } : problem;
    }
    if (data.session.user.email?.toLowerCase() !== email) {
      await discard(auth);
      return { kind: 'link_invalid' };
    }
    session = data.session;
  } else {
    return step;
  }

  const result = await finishSignIn(deps, session, email);
  if (result.kind !== 'signed_in') await discard(auth);
  return result;
}
