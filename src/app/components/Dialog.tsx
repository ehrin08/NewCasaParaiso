// A native dialog, shown over the page while it is on screen (catalogue screen spec,
// section 5). The browser keeps focus inside and returns it to the opener on closing.

import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';

export function Dialog({
  title,
  message,
  alert = false,
  attempt = 0,
  onClose,
  children,
}: {
  title: string;
  message?: string;
  /** The message is announced: something was refused. */
  alert?: boolean;
  /** Raised when the same words come again, to announce them and move focus again. */
  attempt?: number;
  /** For Escape. */
  onClose: () => void;
  /** The buttons. The one with `data-focus` takes focus, otherwise the first. */
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();

  useLayoutEffect(() => {
    const box = dialog.current!;
    if (!box.open) box.showModal();
    return () => box.close();
  }, []);

  // On opening, and again when other words take the place of the first.
  useLayoutEffect(() => {
    const box = dialog.current!;
    if (!box.open) box.showModal();
    (box.querySelector<HTMLElement>('[data-focus]') ?? box.querySelector('button'))?.focus();
  }, [title, message, attempt]);

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby={titleId}
      aria-describedby={message ? messageId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The browser may close it on a second Escape without asking. Not after our own
      // closing, when the dialog is already gone.
      onClose={() => {
        if (dialog.current && !dialog.current.open) onClose();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {message && (
        <p key={`${attempt} ${message}`} id={messageId} role={alert ? 'alert' : undefined}>
          {message}
        </p>
      )}
      <div className="dialog-actions">{children}</div>
    </dialog>
  );
}
