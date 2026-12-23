// When a form's messages appear and disappear (screen spec 2.1). Submitting checks
// every field with the form's own validation function.

import type { FieldErrors } from '../auth/validation.ts';

type Validate<Field extends string> = (values: Record<Field, string>) => FieldErrors<Field>;

/** Passwords are never trimmed, so spaces count in them. */
const hasValue = (field: string, value: string) =>
  (/password/i.test(field) ? value : value.trim()) !== '';

export function afterBlur<Field extends string>(
  errors: FieldErrors<Field>,
  values: Record<Field, string>,
  field: NoInfer<Field>,
  validate: Validate<Field>,
): FieldErrors<Field> {
  if (!hasValue(field, values[field])) return errors;
  // Leaving only adds a message. Removing is for typing, or a server refusal would
  // vanish on leaving and move the button just as it is pressed.
  const message = validate(values)[field];
  return message ? { ...errors, [field]: message } : errors;
}

/** Re-checks only the fields already marked, so typing never adds a new message. */
export function afterChange<Field extends string>(
  errors: FieldErrors<Field>,
  values: Record<Field, string>,
  validate: Validate<Field>,
): FieldErrors<Field> {
  const found = validate(values);
  const next: FieldErrors<Field> = {};
  for (const field of Object.keys(errors) as Field[]) {
    if (errors[field] && found[field]) next[field] = found[field];
  }
  return next;
}
