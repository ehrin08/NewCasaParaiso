import { LoadingPill } from './components/LoadingPill.tsx';
import { BUSINESS_NAME } from './text.ts';
import { useTitle } from './useTitle.ts';

/** While the app checks who is signed in: no protected content and no form (3.5). */
export function FirstLoad() {
  useTitle();
  return (
    <main className="first-load">
      <p className="business">{BUSINESS_NAME}</p>
      <LoadingPill />
    </main>
  );
}
