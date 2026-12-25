// The four home pages (screen spec 5.7). Nothing on them comes from data yet.

import { useState } from 'react';
import type { Home } from '../../shared/api.ts';
import { EmptyState } from '../app/components/EmptyState.tsx';
import { PageHeading } from '../app/components/PageHeading.tsx';
import { homeLine } from '../app/screens.ts';

const HEADINGS: Record<Home, string> = {
  admin: 'Today at Casa Paraiso',
  reception: 'Reception Today',
  therapist: 'Your day',
  appointments: 'A little time for yourself.',
};

export function HomePage({ home }: { home: Home }) {
  const [now] = useState(() => new Date());
  return (
    <div className="page">
      <PageHeading>{HEADINGS[home]}</PageHeading>
      <p className="lead">{homeLine(home, now)}</p>
      <EmptyState title="Nothing to show yet">
        {home === 'appointments'
          ? 'Appointments are not shown here yet.'
          : 'This page does not show any information yet.'}
      </EmptyState>
    </div>
  );
}
