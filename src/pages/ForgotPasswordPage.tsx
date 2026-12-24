// Forgot password (screen spec 5.5).

import { type FormEvent, useRef, useState } from 'react';
import { Link } from 'react-router';
import { type AlertContent, problemAlert } from '../app/alerts.ts';
import { carriedForgotEmail } from '../app/carried.ts';
import { Button } from '../app/components/Button.tsx';
import { Captcha, type CaptchaHandle } from '../app/components/Captcha.tsx';
import { FormAlert } from '../app/components/FormAlert.tsx';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { TextField } from '../app/components/TextField.tsx';
import { useCooldown } from '../app/useCooldown.ts';
import { useFields } from '../app/useFields.ts';
import { useOnPageHide } from '../app/useOnPageHide.ts';
import { useTitle } from '../app/useTitle.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import { validateEmail } from '../auth/validation.ts';

const validate = ({ email }: { email: string }) => {
  const message = validateEmail(email);
  return message ? { email: message } : {};
};

export function ForgotPasswordPage() {
  const { actions } = useAuth();
  const captcha = useRef<CaptchaHandle>(null);
  const fields = useFields({ email: carriedForgotEmail() }, validate);
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<AlertContent | null>(null);
  const cooldown = useCooldown('recover');
  useTitle('Forgot password');
  // A page restored by Back after a full load must show nothing of the last person.
  useOnPageHide(() => {
    fields.clear();
    setAlert(null);
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || cooldown.seconds) return;
    setAlert(null);
    if (!fields.check()) return;
    const token = captcha.current!.take();
    if (!token) return;

    setPending(true);
    const result = await actions.forgotPassword({ ...fields.values, ...token });
    captcha.current?.reset();
    setPending(false);

    if (result.kind === 'sent') {
      // The same words for every email.
      setAlert({
        tone: 'success',
        lines: ['If an account exists for that email, a password reset link has been sent.'],
      });
      cooldown.start();
    } else {
      setAlert(problemAlert(result));
    }
  }

  return (
    <>
      <PageHeading>Reset your password</PageHeading>
      <p className="lead">Enter your email and we will send a secure password reset link.</p>
      {alert && <FormAlert {...alert} autoFocus />}
      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        <TextField
          {...fields.bind('email')}
          label="Email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <Captcha ref={captcha} />
        <Button
          type="submit"
          block
          pending={pending}
          pendingLabel="Sending..."
          unavailable={cooldown.seconds > 0}
        >
          Send reset link
        </Button>
        {cooldown.seconds > 0 && (
          <p className="wait">You can send again in {cooldown.seconds} seconds.</p>
        )}
      </form>
      <p className="alone">
        <Link to="/sign-in">Back to sign in</Link>
      </p>
    </>
  );
}
