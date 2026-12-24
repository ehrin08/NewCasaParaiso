// Sign in (screen spec 5.4).

import { type FormEvent, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router';
import { type AlertContent, noticeAlert, problemAlert } from '../app/alerts.ts';
import { carryCheckEmail, carryForgotEmail } from '../app/carried.ts';
import { Button } from '../app/components/Button.tsx';
import { Captcha, type CaptchaHandle } from '../app/components/Captcha.tsx';
import { FormAlert } from '../app/components/FormAlert.tsx';
import { GoogleButton } from '../app/components/GoogleButton.tsx';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { PasswordField } from '../app/components/PasswordField.tsx';
import { TextField } from '../app/components/TextField.tsx';
import type { GuestContext } from '../app/guest-context.ts';
import { googleAlert } from '../app/screens.ts';
import { useAlive } from '../app/useAlive.ts';
import { useFields } from '../app/useFields.ts';
import { useGoogleStart } from '../app/useGoogleStart.ts';
import { useOnPageHide } from '../app/useOnPageHide.ts';
import { useTitle } from '../app/useTitle.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import { validateSignInForm } from '../auth/validation.ts';
import { HOMES } from '../../shared/roles.ts';

export function SignInPage() {
  const { state, actions, googleSignIn, dismissNotice } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { showNoProfile, stays } = useOutletContext<GuestContext>();
  const captcha = useRef<CaptchaHandle>(null);
  const fields = useFields({ email: '', password: '' }, validateSignInForm);
  const [pending, setPending] = useState(false);
  const alive = useAlive();
  // What /google-callback or /reset-password passed on: copied once. The layout around
  // this screen then removes it from the history entry.
  const passed = location.state as { google?: unknown; refused?: unknown } | null;
  const passedResult = passed?.google ?? (passed?.refused ? { kind: passed.refused } : undefined);
  const [alert, setAlert] = useState<AlertContent | null>(() => googleAlert(passedResult));
  useTitle('Sign in');
  // A page restored by Back after a full load must show nothing of the last person.
  useOnPageHide(() => {
    fields.clear();
    setAlert(null);
    dismissNotice();
  });

  const google = useGoogleStart({
    onStart() {
      setAlert(null);
      // Back from Google must not bring a typed password with it.
      fields.set('password', '');
      fields.dropWaiting();
    },
    onFail() {
      setAlert(problemAlert({ kind: 'unavailable' }));
    },
  });

  const notice = state.status === 'signed_out' && state.notice;
  const shown = alert ?? (notice ? noticeAlert(notice) : null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || google.pending) return;
    // A notice or an old result is gone after a new submit.
    setAlert(null);
    dismissNotice();
    if (!fields.check()) return;
    const token = captcha.current!.take();
    if (!token) return;

    setPending(true);
    const result = await actions.signIn({ ...fields.values, ...token });
    captcha.current?.reset();
    // Signed in: the layout around this screen goes on to the person's home.
    if (result.kind === 'signed_in') {
      if (stays && alive.current) void navigate(HOMES[result.home].path, { replace: true });
      return;
    }
    // A late answer must not move someone who has gone to another screen.
    if (!alive.current) return;
    setPending(false);

    if (result.kind === 'unverified') {
      carryCheckEmail({ email: result.email, from: 'sign_in' });
      void navigate('/check-email');
    } else if (result.kind === 'no_profile') {
      showNoProfile(result.reference);
    } else {
      if (result.kind === 'wrong_details' || result.kind === 'inactive') {
        fields.set('password', '');
      }
      setAlert(problemAlert(result));
    }
  }

  return (
    <>
      <PageHeading autoFocus={!shown}>Welcome to Casa Paraiso</PageHeading>
      <p className="lead">Your calm doorway</p>
      {shown && <FormAlert {...shown} autoFocus />}
      {googleSignIn && (
        <GoogleButton pending={google.pending} unavailable={pending} onPress={google.start} />
      )}
      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        <TextField
          {...fields.bind('email', !google.pending)}
          label="Email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <PasswordField
          {...fields.bind('password', !google.pending)}
          label="Password"
          autoComplete="current-password"
          required
        />
        <p className="forgot">
          <Link to="/forgot-password" onClick={() => carryForgotEmail(fields.values.email.trim())}>
            Forgot password?
          </Link>
        </p>
        <Captcha ref={captcha} />
        <Button
          type="submit"
          block
          pending={pending}
          pendingLabel="Signing in..."
          unavailable={google.pending}
        >
          Sign in
        </Button>
      </form>
      <p className="alone">
        New here? <Link to="/sign-up">Create an account</Link>
      </p>
    </>
  );
}
