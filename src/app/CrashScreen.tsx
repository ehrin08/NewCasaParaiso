import { useState } from 'react';
import { newReference } from '../auth/errors.ts';
import { ErrorScreen } from './ErrorScreen.tsx';
import { PlainShell } from './shells/PlainShell.tsx';

/** The 500 page for a fault in the app itself. It needs no server data. */
export function CrashScreen() {
  const [reference] = useState(newReference);
  return (
    <PlainShell>
      <ErrorScreen status={500} reference={reference} />
    </PlainShell>
  );
}
