import { useState } from 'react';
import { TextField, type TextFieldProps } from './TextField.tsx';

export function PasswordField({
  revealName = 'password',
  ...props
}: Omit<TextFieldProps, 'type'> & {
  /** Completes the button's name: "Show password" or "Hide password", for example. */
  revealName?: 'password' | 'confirm password';
}) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      type={shown ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      suffix={
        <button
          type="button"
          className="reveal"
          aria-label={`${shown ? 'Hide' : 'Show'} ${revealName}`}
          onClick={() => setShown(!shown)}
        >
          {shown ? 'Hide' : 'Show'}
        </button>
      }
    />
  );
}
