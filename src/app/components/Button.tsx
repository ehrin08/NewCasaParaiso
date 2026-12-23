import type { ButtonHTMLAttributes, MouseEvent, Ref } from 'react';
import { buttonClass, type ButtonLook } from './buttonClass.ts';
import { useRipple } from './ripple.tsx';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style' | 'disabled'> &
  ButtonLook & {
    /** Shows `pendingLabel` and ignores presses. The button keeps focus. */
    pending?: boolean;
    pendingLabel?: string;
    /** Ignores presses and keeps its label, for example during a 60 second wait. */
    unavailable?: boolean;
    ref?: Ref<HTMLButtonElement>;
  };

export function Button({
  variant,
  small,
  block,
  pending = false,
  pendingLabel,
  unavailable = false,
  type = 'button',
  onClick,
  children,
  ...rest
}: Props) {
  const { onPointerDown, ripple } = useRipple();
  const blocked = pending || unavailable;

  function press(event: MouseEvent<HTMLButtonElement>) {
    // Also stops a submit, including one made with the Enter key.
    if (blocked) event.preventDefault();
    else onClick?.(event);
  }

  return (
    <button
      {...rest}
      type={type}
      className={buttonClass({ variant, small, block })}
      aria-disabled={blocked || undefined}
      onClick={press}
      onPointerDown={onPointerDown}
    >
      {pending && pendingLabel ? pendingLabel : children}
      {ripple}
    </button>
  );
}
