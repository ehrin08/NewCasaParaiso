// Sign up (screen spec 5.1).

import { type FormEvent, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { type AlertContent, problemAlert } from '../app/alerts.ts';
import { carryCheckEmail } from '../app/carried.ts';
import { Button } from '../app/components/Button.tsx';
import { Captcha, type CaptchaHandle } from '../app/components/Captcha.tsx';
import { FormAlert } from '../app/components/FormAlert.tsx';
import { GoogleButton } from '../app/components/GoogleButton.tsx';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { PasswordField } from '../app/components/PasswordField.tsx';
import { TextField } from '../app/components/TextField.tsx';
import { useAlive } from '../app/useAlive.ts';
import { useFields } from '../app/useFields.ts';
import { useGoogleStart } from '../app/useGoogleStart.ts';
import { useOnPageHide } from '../app/useOnPageHide.ts';
import { useTitle } from '../app/useTitle.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import { validateSignUpForm } from '../auth/validation.ts';

export function SignUpPage() {
  const { actions, googleSignIn } = useAuth();
  const navigate = useNavigate();
  const captcha = useRef<CaptchaHandle>(null);
  const fields = useFields(
    { name: '', email: '', phone: '', password: '', confirmPassword: '' },
    validateSignUpForm,
  );
  const [pending, setPending] = useState(false);
  const alive = useAlive();
  const [alert, setAlert] = useState<AlertContent | null>(null);
  useTitle('Sign up');
  // A page restored by Back after a full load must show nothing of the last person.
  useOnPageHide(() => {
    fields.clear();
    setAlert(null);
  });

  const google = useGoogleStart({
    onStart() {
      setAlert(null);
      // Back from Google must not bring a typed password with it.
      fields.set('password', '');
      fields.set('confirmPassword', '');
      fields.dropWaiting();
    },
    onFail() {
      setAlert(problemAlert({ kind: 'unavailable' }));
    },
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || google.pending) return;
    setAlert(null);
    if (!fields.check()) return;
    const token = captcha.current!.take();
    if (!token) return;

    setPending(true);
    const result = await actions.signUp({ ...fields.values, ...token });
    // A late answer must not move someone who has gone to another screen.
    if (!alive.current) return;
    captcha.current?.reset();
    setPending(false);

    if (result.kind === 'sent') {
      // The same screen for a new and an existing email.
      carryCheckEmail({ email: result.email, from: 'sign_up' });
      void navigate('/check-email');
    } else if (result.kind === 'email_invalid') {
      fields.reject('email', 'Enter a valid email address.');
    } else if (result.kind === 'password_rejected') {
      fields.reject('password', 'This password is not accepted. Choose a different one.');
    } else {
      setAlert(problemAlert(result));
    }
  }

  const checking = !google.pending;

  return (
    <>
      <PageHeading>Create your spa account</PageHeading>
      <p className="lead">Register as a customer of Casa Paraiso.</p>
      {alert && <FormAlert {...alert} autoFocus />}
      {googleSignIn && (
        <GoogleButton pending={google.pending} unavailable={pending} onPress={google.start} />
      )}
      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        <TextField
          {...fields.bind('name', checking)}
          label="Name"
          autoComplete="name"
          autoCapitalize="words"
          required
        />
        <TextField
          {...fields.bind('email', checking)}
          label="Email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <TextField
          {...fields.bind('phone', checking)}
          label="Phone (optional)"
          type="tel"
          autoComplete="tel"
        />
        <PasswordField
          {...fields.bind('password', checking)}
          label="Password"
          help="At least 8 characters."
          autoComplete="new-password"
          required
        />
        <PasswordField
          {...fields.bind('confirmPassword', checking)}
          label="Confirm password"
          revealName="confirm password"
          autoComplete="new-password"
          required
        />
        <Captcha ref={captcha} />
        <Button
          type="submit"
          block
          pending={pending}
          pendingLabel="Creating account..."
          unavailable={google.pending}
        >
          Create account
        </Button>
      </form>
      <p className="alone">
        Already have an account? <Link to="/sign-in">Sign in</Link>
      </p>
    </>
  );
}
