import { type InputHTMLAttributes, type ReactNode, type Ref, useId } from 'react';
import { FieldError } from './FieldError.tsx';

export type TextFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  // No maxLength: it cuts text silently (screen spec 2.1).
  'className' | 'style' | 'maxLength' | 'required'
> & {
  label: string;
  /** Shown between the label and the input. */
  help?: string;
  /** The message below the input. Empty or absent means the field is not marked. */
  error?: string | null;
  required?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function TextField({
  label,
  help,
  error,
  required,
  id,
  ref,
  type = 'text',
  suffix,
  lead,
  note,
  ...input
}: TextFieldProps & {
  suffix?: ReactNode;
  /** Shown inside the input at the left, such as a currency sign. Not read out. */
  lead?: string;
  /** Shown under the input, and read with the field. */
  note?: string;
}) {
  const made = useId();
  const inputId = id ?? made;
  const helpId = `${inputId}-help`;
  const errorId = `${inputId}-error`;
  const noteId = `${inputId}-note`;
  const describedBy = [help && helpId, note && noteId, error && errorId].filter(Boolean).join(' ');

  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      {help && (
        <p className="help" id={helpId}>
          {help}
        </p>
      )}
      <div
        className={['control', suffix && 'control-with-suffix', lead && 'control-with-lead']
          .filter(Boolean)
          .join(' ')}
      >
        {lead && (
          <span className="lead-sign" aria-hidden="true">
            {lead}
          </span>
        )}
        <input
          {...input}
          ref={ref}
          id={inputId}
          type={type}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
        />
        {suffix}
      </div>
      {note && (
        <p className="field-note" id={noteId}>
          {note}
        </p>
      )}
      <FieldError id={errorId} error={error} />
    </div>
  );
}
