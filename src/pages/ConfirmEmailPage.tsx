// Confirm your email (screen spec 5.3). Opening the link sends nothing: it is used only
// when the right email and password are entered (AC-13).

import { type FormEvent, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { STAY } from '../app/access.ts';
import { type Problem, problemAlert } from '../app/alerts.ts';
import { carryCheckEmail, carryForgotEmail } from '../app/carried.ts';
import { Button } from '../app/components/Button.tsx';
import { Captcha, type CaptchaHandle } from '../app/components/Captcha.tsx';
import { FormAlert } from '../app/components/FormAlert.tsx';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { PasswordField } from '../app/components/PasswordField.tsx';
import { ResendForm } from '../app/components/ResendForm.tsx';
import { TextField } from '../app/components/TextField.tsx';
import { InvalidLink, LinkPage, type OpenedLink } from '../app/LinkPage.tsx';
import { useAlive } from '../app/useAlive.ts';
import { useFields } from '../app/useFields.ts';
import { useTitle } from '../app/useTitle.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import { validateSignInForm } from '../auth/validation.ts';
import { HOMES } from '../../shared/roles.ts';

export function ConfirmEmailPage() {
  return <LinkPage kind="confirm">{(link) => <ConfirmEmail {...link} />}</LinkPage>;
}

function ConfirmEmail({ token, showNoProfile }: OpenedLink) {
  // Set once the link turns out to be no good: the email typed by then, if any.
  const [deadFor, setDeadFor] = useState<string | null>(null);

  if (!token || deadFor !== null) {
    return (
      <InvalidLink>
        <ResendForm typed={deadFor ?? ''} />
      </InvalidLink>
    );
  }
  return <ConfirmForm token={token} onDead={setDeadFor} showNoProfile={showNoProfile} />;
}

function ConfirmForm({
  token,
  onDead,
  showNoProfile,
}: {
  token: string;
  onDead: (email: string) => void;
  showNoProfile: OpenedLink['showNoProfile'];
}) {
  const { actions } = useAuth();
  const navigate = useNavigate();
  const captcha = useRef<CaptchaHandle>(null);
  const fields = useFields({ email: '', password: '' }, validateSignInForm);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const alive = useAlive();
  useTitle('Confirm your email');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setProblem(null);
    if (!fields.check()) return;
    const captchaToken = captcha.current!.take();
    if (!captchaToken) return;

    setPending(true);
    const result = await actions.confirmEmail({ ...fields.values, ...captchaToken, token });
    // A late answer must not move someone who has gone to another screen.
    if (!alive.current) return;
    captcha.current?.reset();
    setPending(false);

    if (result.kind === 'signed_in') {
      // In place of this entry: Back must not return to a used link.
      void navigate(HOMES[result.home].path, { replace: true });
    } else if (result.kind === 'link_invalid') {
      onDead(fields.values.email.trim());
    } else if (result.kind === 'no_profile') {
      showNoProfile(result.reference);
    } else if (result.kind === 'unverified') {
      carryCheckEmail({ email: result.email, from: 'sign_in' });
      void navigate('/check-email', { replace: true, state: STAY });
    } else {
      if (result.kind === 'wrong_details' || result.kind === 'inactive') {
        fields.set('password', '');
      }
      setProblem(result);
    }
  }

  return (
    <>
      <PageHeading>Confirm your email</PageHeading>
      <p className="lead">Enter the email and password you signed up with.</p>
      {problem && (
        <FormAlert {...problemAlert(problem)} autoFocus>
          {problem.kind === 'wrong_details' && (
            <p>
              If you did not choose this password, use{' '}
              <Link
                to="/forgot-password"
                state={STAY}
                onClick={() => carryForgotEmail(fields.values.email.trim())}
              >
                Forgot password
              </Link>
              .
            </p>
          )}
        </FormAlert>
      )}
      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        <TextField
          {...fields.bind('email')}
          label="Email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <PasswordField
          {...fields.bind('password')}
          label="Password"
          autoComplete="current-password"
          required
        />
        <Captcha ref={captcha} />
        <Button type="submit" block pending={pending} pendingLabel="Confirming...">
          Confirm email
        </Button>
      </form>
      <p className="alone">
        <Link to="/sign-in" state={STAY}>
          Already verified? Sign in.
        </Link>
      </p>
    </>
  );
}
