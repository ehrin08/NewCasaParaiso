// Field rules and their exact messages: screen spec sections 5.1, 5.4 and 5.6.
// A function returns the message to show, or null.

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Counts characters as the database does, so an emoji is one.
const length = (value: string) => [...value].length;

export function validateName(value: string): string | null {
  const name = value.trim();
  if (!name) return 'Enter your name.';
  if (length(name) > 255) return 'Use 255 characters or fewer.';
  return null;
}

export function validateEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return 'Enter your email.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  return null;
}

export function validatePhone(value: string): string | null {
  return length(value.trim()) > 30 ? 'Use 30 characters or fewer.' : null;
}

/** For choosing a password. Never trimmed. */
export function validateNewPassword(value: string): string | null {
  if (!value) return 'Enter a password.';
  if (length(value) < 8) return 'Use at least 8 characters.';
  if (new TextEncoder().encode(value).length > 72) {
    return 'This password is too long. Use a shorter one.';
  }
  return null;
}

export function validateConfirmPassword(password: string, confirmation: string): string | null {
  if (!confirmation) return 'Enter the password again.';
  if (confirmation !== password) return 'The passwords do not match.';
  return null;
}

export function validateSignInPassword(value: string): string | null {
  return value ? null : 'Enter your password.';
}

export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

// Keeps the given (screen) order, so the first key is the field to focus.
function collect<Field extends string>(
  results: [Field, string | null][],
): FieldErrors<Field> {
  const errors: FieldErrors<Field> = {};
  for (const [field, message] of results) if (message) errors[field] = message;
  return errors;
}

export interface SignUpValues {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export function validateSignUpForm(v: SignUpValues) {
  return collect<keyof SignUpValues>([
    ['name', validateName(v.name)],
    ['email', validateEmail(v.email)],
    ['phone', validatePhone(v.phone)],
    ['password', validateNewPassword(v.password)],
    ['confirmPassword', validateConfirmPassword(v.password, v.confirmPassword)],
  ]);
}

/** Sign in and Confirm your email. */
export function validateSignInForm(v: { email: string; password: string }) {
  return collect<'email' | 'password'>([
    ['email', validateEmail(v.email)],
    ['password', validateSignInPassword(v.password)],
  ]);
}

export function validateResetForm(v: { password: string; confirmPassword: string }) {
  return collect<'password' | 'confirmPassword'>([
    ['password', validateNewPassword(v.password)],
    ['confirmPassword', validateConfirmPassword(v.password, v.confirmPassword)],
  ]);
}
