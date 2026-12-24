// Check your email (screen spec 5.2).

import { useState } from 'react';
import { Link } from 'react-router';
import { carriedCheckEmail, carryForgotEmail } from '../app/carried.ts';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { ResendForm } from '../app/components/ResendForm.tsx';
import { useOnPageHide } from '../app/useOnPageHide.ts';
import { useTitle } from '../app/useTitle.ts';

export function CheckEmailPage() {
  // Variant A or B with an address, C without one.
  const [carried, setCarried] = useState(carriedCheckEmail);
  useTitle('Check your email');
  // Left by a full load: a restored page asks for the email again.
  useOnPageHide(() => setCarried(null));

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
      <ResendForm address={carried?.email}>
        {(email) => (
          <>
            <p className="alone">
              No email? Check your spam folder, or try{' '}
              <Link to="/forgot-password" onClick={() => carryForgotEmail(email.trim())}>
                Forgot password
              </Link>
              .
            </p>
            <p className="alone">
              <Link to="/sign-in">Back to sign in</Link>
            </p>
          </>
        )}
      </ResendForm>
    </>
  );
}
