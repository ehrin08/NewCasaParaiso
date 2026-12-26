import type { ReactNode } from 'react';

export function EmptyState({
  title,
  children,
  action,
  focusable = false,
}: {
  title: string;
  children: ReactNode;
  /** A button or link under the sentence. */
  action?: ReactNode;
  /** The title can take focus from the app. */
  focusable?: boolean;
}) {
  return (
    <section className="empty">
      <h2 tabIndex={focusable ? -1 : undefined}>{title}</h2>
      <p>{children}</p>
      {action && <div className="empty-action">{action}</div>}
    </section>
  );
}
