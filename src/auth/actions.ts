// Sign up, send again, sign in, sign out and forgot password. Each returns a plain
// result for a screen to switch on. Confirming and resetting are in their own files.
// Validate the fields first (validation.ts).

import type { TemporaryAuth } from './clients.ts';
import { type EmailSendOutcome, mapEmailSendError, mapSignInError } from './errors.ts';
import { caught, discard, type FinishResult, finishSignIn, type FlowDeps } from './finish-sign-in.ts';
import { normalizeEmail } from './validation.ts';

export interface SignUpInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  /** Left out when there is no site key. */
  captchaToken?: string;
}

export interface EmailInput {
  email: string;
  captchaToken?: string;
}

export interface SignInInput extends EmailInput {
  password: string;
}

export type SignUpResult =
  | { kind: 'sent'; email: string }
  | Exclude<EmailSendOutcome, { kind: 'sent' }>;

/** For "Send it again" and forgot password. */
export type EmailResult = Exclude<
  EmailSendOutcome,
  { kind: 'email_invalid' } | { kind: 'password_rejected' }
>;

export type SignInResult = FinishResult | { kind: 'wrong_details' } | { kind: 'captcha_failed' };

/** Step one of signing in and of confirming an email. */
export async function signInTemporary(
  auth: TemporaryAuth,
  { email, password, captchaToken }: SignInInput,
) {
  const { data, error } = await caught(
    auth.signInWithPassword({ email, password, options: { captchaToken } }),
  );
  if (data.session && !error) return { kind: 'session' as const, session: data.session };
  return mapSignInError(error);
}

export function createAuthActions(deps: FlowDeps) {
  async function sendEmail(
    action: 'resend' | 'recover',
    call: (auth: TemporaryAuth) => Promise<{ error: unknown }>,
  ): Promise<EmailResult> {
    deps.session.dismissNotice();
    const { error } = await caught(call(deps.temporary()));
    // For these two actions the table never gives a field result.
    return mapEmailSendError(action, error) as EmailResult;
  }

  return {
    async signUp(input: SignUpInput): Promise<SignUpResult> {
      deps.session.dismissNotice();
      const email = normalizeEmail(input.email);
      const { error } = await caught(
        deps.temporary().signUp({
          email,
          password: input.password,
          options: {
            data: { name: input.name.trim(), phone: input.phone.trim() },
            captchaToken: input.captchaToken,
          },
        }),
      );
      const outcome = mapEmailSendError('signUp', error);
      return outcome.kind === 'sent' ? { kind: 'sent', email } : outcome;
    },

    resendVerification: ({ email, captchaToken }: EmailInput) =>
      sendEmail('resend', (auth) =>
        auth.resend({ type: 'signup', email: normalizeEmail(email), options: { captchaToken } }),
      ),

    forgotPassword: ({ email, captchaToken }: EmailInput) =>
      sendEmail('recover', (auth) =>
        auth.resetPasswordForEmail(normalizeEmail(email), { captchaToken }),
      ),

    async signIn(input: SignInInput): Promise<SignInResult> {
      deps.session.dismissNotice();
      const auth = deps.temporary();
      const email = normalizeEmail(input.email);
      const step = await signInTemporary(auth, { ...input, email });
      if (step.kind === 'email_not_confirmed') return { kind: 'unverified', email };
      if (step.kind !== 'session') return step;
      const result = await finishSignIn(deps, step.session, email);
      if (result.kind !== 'signed_in') await discard(auth);
      return result;
    },

    async signOut(): Promise<{ kind: 'signed_out' }> {
      await deps.session.signOut();
      return { kind: 'signed_out' };
    },
  };
}

export type AuthActions = ReturnType<typeof createAuthActions>;
