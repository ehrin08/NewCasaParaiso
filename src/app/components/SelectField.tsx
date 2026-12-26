import { type Ref, useId } from 'react';
import { FieldError } from './FieldError.tsx';

export function SelectField({
  label,
  value,
  options,
  onChange,
  help,
  error,
  name,
  required,
  onBlur,
  ref,
}: {
  label: string;
  value: string;
  /** Each as [value, words]. */
  options: [string, string][];
  onChange: (value: string) => void;
  help?: string;
  error?: string | null;
  name?: string;
  required?: boolean;
  onBlur?: () => void;
  ref?: Ref<HTMLSelectElement>;
}) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help && helpId, error && errorId].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {help && (
        <p className="help" id={helpId}>
          {help}
        </p>
      )}
      <div className="control">
        <select
          id={id}
          ref={ref}
          name={name}
          value={value}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
        >
          {options.map(([option, words]) => (
            <option key={option} value={option}>
              {words}
            </option>
          ))}
        </select>
      </div>
      <FieldError id={errorId} error={error} />
    </div>
  );
}
