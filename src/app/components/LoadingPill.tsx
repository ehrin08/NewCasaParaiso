import { useEffect, useState } from 'react';

/** "Loading" with a thin bar at the top, after 300 ms so quick answers show nothing. */
export function LoadingPill() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 300);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="loading" role="status">
      {shown && (
        <span className="loading-pill">
          Loading
          <span className="loading-bar" aria-hidden="true" />
        </span>
      )}
    </div>
  );
}
