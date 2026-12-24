// "Send it again", with its 60 second wait (screen spec 5.2 and 5.3).

import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { validateEmail } from '../../auth/validation.ts';
import { type AlertContent, problemAlert } from '../alerts.ts';
import { useCooldown } from '../useCooldown.ts';
import { useFields } from '../useFields.ts';
import { useOnPageHide } from '../useOnPageHide.ts';
import { Button } from './Button.tsx';
import { Captcha, type CaptchaHandle } from './Captcha.tsx';
import { FormAlert } from './FormAlert.tsx';
import { TextField } from './TextField.tsx';

const validate = ({ email }: { email: string }) => {
  const message = validateEmail(email);
  return message ? { email: message } : {};
};

export function ResendForm({
  address,
  typed = '',
  children,
}: {
  /** The address to send to. Without one, the form asks for it. */
  address?: string;
  /** What the email field starts with. */
  typed?: string;
  /** What follows the form, given the email as it now stands. */
  children?: (email: string) => ReactNode;
}) {
  const { actions } = useAuth();
  const captcha = useRef<CaptchaHandle>(null);
  const fields = useFields({ email: address ?? typed }, validate);
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<AlertContent | null>(null);
  const cooldown = useCooldown('resend');
  // A page restored by Back after a full load must show nothing of the last person.
  useOnPageHide(() => {
    fields.clear();
    setAlert(null);
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || cooldown.seconds) return;
    setAlert(null);
    if (!address && !fields.check()) return;
    const token = captcha.current!.take();
    if (!token) return;

    setPending(true);
    const result = await actions.resendVerification({ email: fields.values.email, ...token });
    captcha.current?.reset();
    setPending(false);

    if (result.kind === 'sent') {
      setAlert({ tone: 'success', lines: ['Verification link sent.'] });
      cooldown.start();
    } else {
      setAlert(problemAlert(result));
    }
  }

  return (
    <>
      {alert && <FormAlert {...alert} autoFocus />}
      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        {!address && (
          <TextField
            {...fields.bind('email')}
            label="Email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        )}
        <Captcha ref={captcha} />
        <Button
          type="submit"
          block
          pending={pending}
          pendingLabel="Sending..."
          unavailable={cooldown.seconds > 0}
        >
          Send it again
        </Button>
        {cooldown.seconds > 0 && (
          <p className="wait">You can send again in {cooldown.seconds} seconds.</p>
        )}
      </form>
      {children?.(fields.values.email)}
    </>
  );
}
