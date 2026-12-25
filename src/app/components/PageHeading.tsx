import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef } from 'react';

/** The one `h1` of a screen. It takes focus when the screen appears (screen spec 3.4). */
export function PageHeading({
  children,
  autoFocus = true,
  ref,
}: {
  children: ReactNode;
  /** false when a notice on the same screen takes focus instead. */
  autoFocus?: boolean;
  ref?: Ref<HTMLHeadingElement>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Only on arrival: a notice that goes away later must not pull focus here.
  const onArrival = useRef(autoFocus);
  useImperativeHandle(ref, () => heading.current!, []);
  useEffect(() => {
    if (onArrival.current) heading.current?.focus();
  }, []);

  return (
    <h1 ref={heading} tabIndex={-1}>
      {children}
    </h1>
  );
}
