import { useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * A new key, and so a new question to the server, each time a screen is opened. Changing
 * what the address keeps of a screen replaces the history entry and keeps the screen.
 */
export function useVisit() {
  const { key, pathname } = useLocation();
  const replaced = useNavigationType() === 'REPLACE';
  const [visit, setVisit] = useState({ key, pathname });
  if (visit.pathname !== pathname || (!replaced && visit.key !== key)) {
    setVisit({ key, pathname });
  }
  return `${visit.pathname}-${visit.key}`;
}
