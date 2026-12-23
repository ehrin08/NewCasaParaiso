import type { ReactNode } from 'react';
import logo from '../../styles/assets/logo.webp';
import { SkipLink } from '../components/SkipLink.tsx';
import { BUSINESS_NAME } from '../text.ts';

/** The one-column signed-out layout of the error pages (screen spec 5.8). */
export function PlainShell({ children }: { children: ReactNode }) {
  return (
    <div className="plain">
      <SkipLink />
      <header className="plain-top">
        <img className="logo" src={logo} alt="" width="204" height="70" />
      </header>
      <main id="main" tabIndex={-1}>
        <div className="column">
          <p className="business">{BUSINESS_NAME}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
