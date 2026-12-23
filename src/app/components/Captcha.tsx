// The security check with its words (screen spec section 4). The widget itself is in
// src/auth/Turnstile.tsx.

import { type Ref, useId, useImperativeHandle, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { Turnstile, type TurnstileHandle } from '../../auth/Turnstile.tsx';
import type { TurnstileStatus } from '../../auth/turnstile.ts';
import { captchaMessage } from '../screens.ts';
import { Button } from './Button.tsx';

export interface CaptchaHandle {
  /**
   * For a submit. The token to send, which is absent when there is no site key, or
   * null when the check is not done: then the message shows and nothing may be sent.
   */
  take(): { captchaToken?: string } | null;
  /** After every submit: a token works once. */
  reset(): void;
}

export function Captcha({ ref }: { ref: Ref<CaptchaHandle> }) {
  const { turnstileSiteKey } = useAuth();
  const widget = useRef<TurnstileHandle>(null);
  const token = useRef<string | null>(null);
  const [status, setStatus] = useState<TurnstileStatus['status']>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const messageId = useId();

  useImperativeHandle(
    ref,
    () => ({
      take() {
        if (!turnstileSiteKey) return {};
        if (token.current) return { captchaToken: token.current };
        setMessage('Complete the security check, then submit again.');
        widget.current?.focus();
        return null;
      },
      reset() {
        token.current = null;
        widget.current?.reset();
      },
    }),
    [turnstileSiteKey],
  );

  if (!turnstileSiteKey) return null;

  function change(next: TurnstileStatus) {
    token.current = next.status === 'token' ? next.token : null;
    setStatus(next.status);
    setMessage((current) => captchaMessage(current, next.status));
  }

  return (
    <div className="captcha">
      <div className={status === 'unavailable' ? 'captcha-box captcha-off' : 'captcha-box'}>
        <Turnstile
          ref={widget}
          siteKey={turnstileSiteKey}
          onChange={change}
          describedBy={messageId}
        />
        {status === 'loading' && <p className="captcha-loading">Loading security check...</p>}
      </div>
      {status === 'unavailable' && (
        <div className="alert alert-error" role="alert">
          <span className="mark" aria-hidden="true">
            !
          </span>
          <div>
            <p>
              The security check could not load. Check your connection or content blocker, then try
              again.
            </p>
            <Button
              variant="secondary"
              small
              onClick={() => {
                widget.current?.retry();
                // This button goes away, so focus moves to the check itself.
                widget.current?.focus();
              }}
            >
              Try again
            </Button>
          </div>
        </div>
      )}
      {/* Always on the page, so that a new message is announced. */}
      <p className="error" role="status" id={messageId}>
        {message && (
          <>
            <span className="mark" aria-hidden="true">
              !
            </span>
            {message}
          </>
        )}
      </p>
    </div>
  );
}
