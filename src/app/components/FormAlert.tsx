import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import type { AlertContent, Tone } from '../alerts.ts';

const MARKS: Record<Tone, string> = { error: '!', info: 'i', success: '✓' };

/** The box above the first field. Errors are alerts, everything else is a status. */
export function FormAlert({
  tone,
  lines,
  children,
  autoFocus = false,
  ref,
}: Partial<AlertContent> & {
  tone: Tone;
  /** Extra content after the lines, for example a link. */
  children?: ReactNode;
  /** Takes focus when it appears and when its text changes. */
  autoFocus?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  const box = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => box.current!, []);
  const text = lines?.join('\n');

  useEffect(() => {
    if (autoFocus) box.current?.focus();
  }, [autoFocus, text]);

  return (
    <div
      ref={box}
      className={`alert alert-${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
      tabIndex={-1}
    >
      <span className="mark" aria-hidden="true">
        {MARKS[tone]}
      </span>
      <div>
        {lines?.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {children}
      </div>
    </div>
  );
}
