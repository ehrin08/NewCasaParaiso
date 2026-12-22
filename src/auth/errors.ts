// What Supabase Auth's answers mean on screen: the table in
// docs/decisions/0003-foundation-and-sign-in-design.md, section 6.
// Provider text and codes never leave this file.

export type RequestProblem =
  | { kind: 'captcha_failed' }
  | { kind: 'rate_limited' }
  | { kind: 'unavailable' }
  | { kind: 'error'; reference: string };

export type EmailSendOutcome =
  | { kind: 'sent' }
  | { kind: 'email_invalid' }
  | { kind: 'password_rejected' }
  | RequestProblem;

export type SignInError = { kind: 'wrong_details' } | { kind: 'email_not_confirmed' } | RequestProblem;

export type EmailSendAction = 'signUp' | 'resend' | 'recover';

// The same alphabet as the Worker's codes: no 0, O, 1 or I.
const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A code made in the browser. It starts with "B-" and is recorded nowhere. */
export function newReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const code = Array.from(bytes, (byte) => REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length]);
  return `B-${code.join('')}`;
}

export interface ErrorParts {
  name: string;
  status: number | undefined;
  code: string | undefined;
  message: string;
}

export function errorParts(error: unknown): ErrorParts {
  const e = (typeof error === 'object' && error !== null ? error : {}) as Record<string, unknown>;
  return {
    name: typeof e.name === 'string' ? e.name : '',
    status: typeof e.status === 'number' ? e.status : undefined,
    code: typeof e.code === 'string' ? e.code : undefined,
    message: typeof e.message === 'string' ? e.message : '',
  };
}

/** No connection, or a gateway error. The library reports a failed fetch as status 0. */
export function isNetworkError(error: unknown): boolean {
  const { name, status } = errorParts(error);
  // Every status above 500 is a gateway or an outage. A plain 500 is an error.
  if (status !== undefined && status > 500) return true;
  return name === 'AuthRetryableFetchError' && status === 0;
}

export function mapOtherError(error: unknown): RequestProblem {
  const { status, code } = errorParts(error);
  if (code === 'over_request_rate_limit' || (status === 429 && !code)) {
    return { kind: 'rate_limited' };
  }
  if (code === 'captcha_failed') return { kind: 'captcha_failed' };
  if (isNetworkError(error)) return { kind: 'unavailable' };
  return { kind: 'error', reference: newReference() };
}

/** Sign up, "Send it again" and forgot password. A failed email send looks like success. */
export function mapEmailSendError(action: EmailSendAction, error: unknown): EmailSendOutcome {
  if (!error) return { kind: 'sent' };
  const { status, code, message } = errorParts(error);
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'email_address_not_authorized' ||
    code === 'user_already_exists' ||
    (status === 500 && message.startsWith('Error sending'))
  ) {
    return { kind: 'sent' };
  }
  // On sign-up, validation_failed is about the email too (Auth v2.200.0).
  if (code === 'email_address_invalid' || code === 'validation_failed') {
    return action === 'signUp' ? { kind: 'email_invalid' } : { kind: 'sent' };
  }
  if (action === 'signUp' && code === 'weak_password') {
    return { kind: 'password_rejected' };
  }
  return mapOtherError(error);
}

/** Sign in, and both steps of confirming an email. */
export function mapSignInError(error: unknown): SignInError {
  const { code } = errorParts(error);
  if (code === 'invalid_credentials' || code === 'user_banned') return { kind: 'wrong_details' };
  if (code === 'email_not_confirmed') return { kind: 'email_not_confirmed' };
  return mapOtherError(error);
}
