// Set a new password (screen spec 5.6). No CAPTCHA, and the link is checked only when
// "Save password" is pressed.

import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { STAY } from '../app/access.ts';
import { type AlertContent, problemAlert } from '../app/alerts.ts';
import { carryCheckEmail } from '../app/carried.ts';
import { Button } from '../app/components/Button.tsx';
import { buttonClass } from '../app/components/buttonClass.ts';
import { FormAlert } from '../app/components/FormAlert.tsx';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { PasswordField } from '../app/components/PasswordField.tsx';
import { useToast } from '../app/components/toastContext.ts';
import { InvalidLink, LinkPage, type OpenedLink } from '../app/LinkPage.tsx';
import { useAlive } from '../app/useAlive.ts';
import { useFields } from '../app/useFields.ts';
import { useTitle } from '../app/useTitle.ts';
import { useAuth } from '../auth/AuthProvider.tsx';
import { validateResetForm } from '../auth/validation.ts';
import { HOMES } from '../../shared/roles.ts';

export function ResetPasswordPage() {
  return <LinkPage kind="reset">{(link) => <ResetPassword {...link} />}</LinkPage>;
}

function ResetPassword({ token, showNoProfile }: OpenedLink) {
  const [dead, setDead] = useState(false);

  if (!token || dead) {
    return (
      <InvalidLink>
        <div className="stack">
          <Link to="/forgot-password" state={STAY} className={buttonClass({ block: true })}>
            Request a new link
          </Link>
        </div>
      </InvalidLink>
    );
  }
  return <ResetForm token={token} onDead={() => setDead(true)} showNoProfile={showNoProfile} />;
}

function ResetForm({
  token,
  onDead,
  showNoProfile,
}: {
  token: string;
  onDead: () => void;
  showNoProfile: OpenedLink['showNoProfile'];
}) {
  const { actions } = useAuth();
  const navigate = useNavigate();
  const showToast = useToast();
  // One per opened link: it keeps the temporary session, so that a save can be retried.
  const [reset] = useState(() => actions.createPasswordReset(token));
  const fields = useFields({ password: '', confirmPassword: '' }, validateResetForm);
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<AlertContent | null>(null);
  const alive = useAlive();
  useTitle('Set a new password');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setAlert(null);
    if (!fields.check()) return;

    setPending(true);
    const result = await reset.save({ password: fields.values.password });
    // Said even if the person has moved on: the password did change.
    if (result.kind === 'signed_in') showToast('Password updated.');
    // A late answer must not move someone who has gone to another screen.
    if (!alive.current) return;
    setPending(false);

    if (result.kind === 'signed_in') {
      void navigate(HOMES[result.home].path, { replace: true });
    } else if (result.kind === 'inactive') {
      void navigate('/sign-in', { replace: true, state: { ...STAY, refused: 'inactive' } });
    } else if (result.kind === 'unverified') {
      carryCheckEmail({ email: result.email, from: 'sign_in' });
      void navigate('/check-email', { replace: true, state: STAY });
    } else if (result.kind === 'link_invalid') {
      onDead();
    } else if (result.kind === 'no_profile') {
      showNoProfile(result.reference);
    } else if (result.kind === 'same_password') {
      fields.reject('password', 'Choose a password you have not used for this account.');
    } else if (result.kind === 'password_rejected') {
      fields.reject('password', 'This password is not accepted. Choose a different one.');
    } else {
      setAlert(problemAlert(result));
    }
  }

  return (
    <>
      <PageHeading>Set a new password</PageHeading>
      {alert && <FormAlert {...alert} autoFocus />}
      <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
        <PasswordField
          {...fields.bind('password')}
          label="New password"
          help="At least 8 characters."
          autoComplete="new-password"
          required
        />
        <PasswordField
          {...fields.bind('confirmPassword')}
          label="Confirm new password"
          revealName="confirm password"
          autoComplete="new-password"
          required
        />
        <Button type="submit" block pending={pending} pendingLabel="Saving...">
          Save password
        </Button>
      </form>
    </>
  );
}
