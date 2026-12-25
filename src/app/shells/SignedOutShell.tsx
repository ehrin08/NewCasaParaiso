import { type ReactNode, useEffect, useRef, useState } from 'react';
import logo from '../../styles/assets/logo.webp';
import { HelpLine } from '../components/HelpLine.tsx';
import { SkipLink } from '../components/SkipLink.tsx';
import { BUSINESS_NAME } from '../text.ts';

// Kept while the app stays open, across signed-out screens. Not stored.
let pausedByPerson = false;

/** True while the tab is hidden or the photo is off screen. */
function useOutOfSight(element: { current: Element | null }) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let offScreen = false;
    const update = () => setAway(offScreen || document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      offScreen = !entry!.isIntersecting;
      update();
    });
    if (element.current) observer.observe(element.current);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [element]);
  return away;
}

/** Sign up, sign in and the other signed-out screens (screen spec 3.1). */
export function SignedOutShell({
  children,
  help = true,
}: {
  children: ReactNode;
  /** The "Need help?" line. Off on the Google return screen. */
  help?: boolean;
}) {
  const [paused, setPaused] = useState(pausedByPerson);
  const photo = useRef<HTMLElement>(null);
  const away = useOutOfSight(photo);

  function toggle() {
    pausedByPerson = !paused;
    setPaused(!paused);
  }

  return (
    <div className="auth">
      <SkipLink />
      <header ref={photo} className={paused || away ? 'auth-photo still' : 'auth-photo'}>
        <div className="scene" aria-hidden="true">
          <div className="scene-photo" />
          <div className="scene-glow" />
        </div>
        {/* No alt text: the business name follows as text. */}
        <img className="logo" src={logo} alt="" width="204" height="70" />
        <button type="button" className="motion-button" onClick={toggle}>
          {paused ? 'Play movement' : 'Pause movement'}
        </button>
      </header>
      <main id="main" className="auth-main" tabIndex={-1}>
        <div className="box">
          <p className="business">{BUSINESS_NAME}</p>
          {children}
          {help && <HelpLine />}
        </div>
      </main>
    </div>
  );
}
