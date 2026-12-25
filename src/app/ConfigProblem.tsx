import { CrashScreen } from './CrashScreen.tsx';
import { PlainShell } from './shells/PlainShell.tsx';
import { useTitle } from './useTitle.ts';

function Explained({ message }: { message: string }) {
  useTitle('Setup needed');
  return (
    <PlainShell>
      <div className="error-page">
        <h1>The app is not set up yet</h1>
        <p className="lead">{message}</p>
        <p className="lead">The names to add are listed in docs/setup.md.</p>
      </div>
    </PlainShell>
  );
}

/** For missing public settings. A developer is told what is missing; visitors see 500. */
export function ConfigProblem({ message }: { message: string | null }) {
  return message ? <Explained message={message} /> : <CrashScreen />;
}
