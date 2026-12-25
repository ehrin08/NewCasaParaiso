import { type Ref, type TextareaHTMLAttributes, useId } from 'react';
import { FieldError } from './FieldError.tsx';

/** As TextField, for several lines. No maxLength: it cuts text silently. */
export function TextArea({
  label,
  error,
  ref,
  ...input
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'style' | 'maxLength'> & {
  label: string;
  error?: string | null;
  ref?: Ref<HTMLTextAreaElement>;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="control">
        <textarea
          {...input}
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </div>
      <FieldError id={errorId} error={error} />
    </div>
  );
}
