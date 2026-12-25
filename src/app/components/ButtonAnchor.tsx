import type { ReactNode } from 'react';
import { buttonClass, type ButtonLook } from './buttonClass.ts';
import { useRipple } from './ripple.tsx';

/** A link that looks like a button. It loads the page afresh. */
export function ButtonAnchor({
  href,
  children,
  ...look
}: ButtonLook & { href: string; children: ReactNode }) {
  const { onPointerDown, ripple } = useRipple();
  return (
    <a href={href} className={buttonClass(look)} onPointerDown={onPointerDown}>
      {children}
      {ripple}
    </a>
  );
}
