import { type InputHTMLAttributes, type ReactNode, type Ref, useId } from 'react';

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
  ...input
}: TextFieldProps & { suffix?: ReactNode }) {
  const made = useId();
  const inputId = id ?? made;
  const helpId = `${inputId}-help`;
  const errorId = `${inputId}-error`;
  const describedBy = [help && helpId, error && errorId].filter(Boolean).join(' ');

  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      {help && (
        <p className="help" id={helpId}>
          {help}
        </p>
      )}
      <div className={suffix ? 'control control-with-suffix' : 'control'}>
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
      {error && (
        <p className="error" id={errorId}>
          <span className="mark" aria-hidden="true">
            !
          </span>
          {error}
        </p>
      )}
    </div>
  );
}
