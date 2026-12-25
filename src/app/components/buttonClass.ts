export interface ButtonLook {
  variant?: 'primary' | 'secondary';
  /** 46 px high instead of 56 px. */
  small?: boolean;
  /** Full width. */
  block?: boolean;
}

/** The classes of a button, also for links that look like one. */
export function buttonClass({ variant = 'primary', small, block }: ButtonLook = {}): string {
  return ['btn', `btn-${variant}`, small && 'btn-small', block && 'btn-block']
    .filter(Boolean)
    .join(' ');
}
