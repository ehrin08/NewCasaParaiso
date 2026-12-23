// Check your email (screen spec 5.2).

import { type FormEvent, useRef, useState } from 'react';
import { Link } from 'react-router';
import { type AlertContent, problemAlert } from '../app/alerts.ts';
import { carriedCheckEmail, carryForgotEmail } from '../app/carried.ts';
import { Button } from '../app/components/Button.tsx';
import { Captcha, type CaptchaHandle } from '../app/components/Captcha.tsx';
import { FormAlert } from '../app/components/FormAlert.tsx';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { TextField } from '../app/components/TextField.tsx';
import { useCooldown } from '../app/useCooldown.ts';
import { useFields } from '../app/useFields.ts';
import { useTitle } from '../app/useTitle.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import { validateEmail } from '../auth/validation.ts';

const validate = ({ email }: { email: string }) => {
  const message = validateEmail(email);
  return message ? { email: message } : {};
};

export function CheckEmailPage() {
  const { actions } = useAuth();
  // Variant A or B with an address, C without one.
  const [carried] = useState(carriedCheckEmail);
  const captcha = useRef<CaptchaHandle>(null);
  const fields = useFields({ email: carried?.email ?? '' }, validate);
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<AlertContent | null>(null);
  const cooldown = useCooldown('resend');
  useTitle('Check your email');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || cooldown.seconds) return;
    setAlert(null);
    if (!carried && !fields.check()) return;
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
      <PageHeading>Check your email</PageHeading>
      <p className="lead">
        {carried?.from === 'sign_up' &&
          `If your account needs to be verified, we sent a link to ${carried.email}. Open it within 60 minutes.`}
        {carried?.from === 'sign_in' &&
          `Your email is not verified yet. Open the link we sent to ${carried.email}, or send a new one.`}
        {!carried && 'Enter your email to send the verification link again.'}
      </p>
      {alert && <FormAlert {...alert} autoFocus />}
      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        {!carried && (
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
      <p className="alone">
        No email? Check your spam folder, or try{' '}
        <Link to="/forgot-password" onClick={() => carryForgotEmail(fields.values.email.trim())}>
          Forgot password
        </Link>
        .
      </p>
      <p className="alone">
        <Link to="/sign-in">Back to sign in</Link>
      </p>
    </>
  );
}
