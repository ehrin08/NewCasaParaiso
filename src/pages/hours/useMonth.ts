import { useEffect, useState } from 'react';
import type { OpeningDays, OpeningHours } from '../../../shared/api.ts';
import type { ApiResult } from '../../auth/api.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { asAnswer } from '../../app/answer.ts';

export interface Month {
  /** The last month answered for. Its heading and days change together. */
  shown: { month: string; result: ApiResult<OpeningDays> } | null;
  /** The month tried again, so that a second failure takes focus. */
  retried: string | null;
  retry: () => void;
}

/**
 * The days of `month`, asked again whenever the hours are read or saved. What is shown
 * stays until the answer for the month now wanted is here; a late answer is dropped.
 */
export function useMonth(month: string | null, hours: OpeningHours | null): Month {
  const { api } = useAuth();
  const [shown, setShown] = useState<Month['shown']>(null);
  const [attempt, setAttempt] = useState(0);
  const [retried, setRetried] = useState<string | null>(null);

  useEffect(() => {
    if (!month) return;
    let current = true;
    void asAnswer(() => api.getOpeningDays(month)).then((result) => {
      if (current) setShown({ month, result });
    });
    return () => {
      current = false;
    };
  }, [api, month, hours, attempt]);

  if (retried !== null && retried !== month) setRetried(null);

  return {
    shown,
    retried,
    retry() {
      setRetried(month);
      setAttempt((count) => count + 1);
    },
  };
}
