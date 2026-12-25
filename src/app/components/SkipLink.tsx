import type { MouseEvent } from 'react';

export function SkipLink() {
  function skip(event: MouseEvent) {
    // Leave the address as it is.
    event.preventDefault();
    document.getElementById('main')?.focus();
  }
  return (
    <a className="skip" href="#main" onClick={skip}>
      Skip to main content
    </a>
  );
}
