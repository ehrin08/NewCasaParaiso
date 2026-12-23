// The security check, unstyled. It reports what happens and leaves the words,
// messages and layout to the screen (screen spec section 4).

import { type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import {
  createScriptLoader,
  mountTurnstile,
  type TurnstileApi,
  type TurnstileStatus,
  type TurnstileWidget,
} from './turnstile.ts';

export interface TurnstileHandle {
  /** After every submit, and when the server rejects the token. */
  reset(): void;
  /** For "Try again" after `unavailable`. */
  retry(): void;
  /** For a submit without a token. */
  focus(): void;
}

let loader: (() => Promise<TurnstileApi>) | null = null;
const loadTurnstile = () =>
  (loader ??= createScriptLoader<HTMLScriptElement>(
    document,
    window as { turnstile?: TurnstileApi },
  ))();

export function Turnstile({
  siteKey,
  onChange,
  describedBy,
  ref,
}: {
  /** null renders nothing: no widget and no token. */
  siteKey: string | null;
  onChange: (status: TurnstileStatus) => void;
  /** The id of the screen's message about the check. */
  describedBy?: string;
  ref?: Ref<TurnstileHandle>;
}) {
  const group = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<TurnstileWidget | null>(null);
  const report = useRef(onChange);

  useEffect(() => {
    report.current = onChange;
  });

  useEffect(() => {
    if (!siteKey || !container.current) return;
    const mounted = mountTurnstile({
      siteKey,
      container: container.current,
      narrow: window.innerWidth < 340,
      load: loadTurnstile,
      onStatus: (status) => report.current(status),
    });
    widget.current = mounted;
    return () => {
      mounted.remove();
      widget.current = null;
    };
  }, [siteKey]);

  useImperativeHandle(
    ref,
    () => ({
      reset: () => widget.current?.reset(),
      retry: () => widget.current?.retry(),
      focus: () => group.current?.focus(),
    }),
    [],
  );

  if (!siteKey) return null;
  return (
    <div
      ref={group}
      role="group"
      aria-label="Security check"
      aria-describedby={describedBy}
      tabIndex={-1}
      className="turnstile"
    >
      <div ref={container} />
    </div>
  );
}
