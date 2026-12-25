// Tick boxes and radio buttons, alone or as a group. The label, help and message follow
// TextField.

import { type InputHTMLAttributes, type ReactNode, type Ref, useId } from 'react';
import { FieldError } from './FieldError.tsx';

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style'> & {
  ref?: Ref<HTMLInputElement>;
};

/** One row of a group. */
export function Choice({ label, ...input }: InputProps & { label: string }) {
  return (
    <label className="choice">
      <input {...input} />
      <span>{label}</span>
    </label>
  );
}

/** A tick box on its own, with its help. */
export function Checkbox({
  label,
  help,
  error,
  ...input
}: InputProps & { label: string; help?: string; error?: string | null }) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help && helpId, error && errorId].filter(Boolean).join(' ');
  return (
    <div className="field">
      <Choice
        {...input}
        type="checkbox"
        label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      />
      {help && (
        <p className="help choice-help" id={helpId}>
          {help}
        </p>
      )}
      <FieldError id={errorId} error={error} />
    </div>
  );
}

export function ChoiceGroup({
  legend,
  help,
  error,
  children,
}: {
  legend: string;
  help?: string;
  error?: string | null;
  children: ReactNode;
}) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help && helpId, error && errorId].filter(Boolean).join(' ');
  return (
    <fieldset className="field choices" aria-describedby={describedBy || undefined}>
      <legend>{legend}</legend>
      {help && (
        <p className="help" id={helpId}>
          {help}
        </p>
      )}
      {children}
      <FieldError id={errorId} error={error} />
    </fieldset>
  );
}
