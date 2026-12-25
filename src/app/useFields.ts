import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { FieldErrors } from '../auth/validation.ts';
import { afterBlur, afterChange } from './field-rules.ts';
import { createPressGate } from './press.ts';

/**
 * The values and messages of one form. `initial` lists the fields in screen order.
 * `validate` returns the message of every wrong field, in the same order.
 */
export function useFields<Field extends string>(
  initial: Record<Field, string>,
  validate: (values: Record<Field, string>) => FieldErrors<Field>,
) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const inputs = useRef<Partial<Record<Field, HTMLElement | null>>>({});
  const presses = useRef<ReturnType<typeof createPressGate>>(null);
  /** The values as drawn, for a message that is shown later. */
  const latest = useRef(values);

  useEffect(() => {
    latest.current = values;
  }, [values]);

  useEffect(() => {
    const gate = createPressGate(window);
    presses.current = gate;
    return () => gate.dispose();
  }, []);

  function show(next: FieldErrors<Field>) {
    // Drawn before focus moves, so that the message is read with the field.
    flushSync(() => setErrors(next));
    const first = Object.keys(initial).find((field) => next[field as Field]);
    if (first) inputs.current[first as Field]?.focus();
  }

  return {
    values,
    errors,
    set(field: Field, value: string) {
      setValues((all) => ({ ...all, [field]: value }));
    },
    /** Props for the input of `field`. `checking` false skips the check on leaving. */
    bind(field: Field, checking = true) {
      return {
        name: field,
        value: values[field],
        error: errors[field] ?? null,
        /** Also for a textarea, a select or the first box of a group. */
        ref: (input: HTMLElement | null) => {
          inputs.current[field] = input;
        },
        onChange: (event: { target: { value: string } }) => {
          const next = { ...values, [field]: event.target.value };
          setValues(next);
          setErrors((current) => afterChange(current, next, validate));
        },
        onBlur: () => {
          if (!checking) return;
          presses.current?.afterPress(() =>
            setErrors((current) => afterBlur(current, latest.current, field, validate)),
          );
        },
      };
    },
    /** As `set`, for several fields at once, and marked fields are checked again. */
    update(changes: Partial<Record<Field, string>>) {
      const next = { ...values, ...changes };
      setValues(next);
      setErrors((current) => afterChange(current, next, validate));
    },
    /** Fills the form afresh and removes every message. */
    load(next: Record<Field, string>) {
      presses.current?.drop();
      latest.current = next;
      setValues(next);
      setErrors({});
    },
    focus(field: Field) {
      inputs.current[field]?.focus();
    },
    /** Empties every field and removes every message. */
    clear() {
      presses.current?.drop();
      const empty = Object.fromEntries(Object.keys(initial).map((field) => [field, '']));
      latest.current = empty as Record<Field, string>;
      setValues(latest.current);
      setErrors({});
    },
    /** Drops messages still waiting for a press to finish. */
    dropWaiting() {
      presses.current?.drop();
    },
    /** On submit: marks every wrong field and focuses the first. True when all are right. */
    check() {
      const found = validate(values);
      show(found);
      return Object.keys(found).length === 0;
    },
    /** For a refusal from the server that belongs to one field. */
    reject(field: Field, message: string) {
      show({ [field]: message } as FieldErrors<Field>);
    },
  };
}
