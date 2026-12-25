import { useEffect, useState } from 'react';
import type { ApiResult } from '../auth/api.ts';
import { asAnswer } from './answer.ts';

/**
 * Asks our API once, when the screen appears. null until it answers. Give the screen a
 * new `key` to ask again.
 */
export function useAnswer<T>(ask: () => Promise<ApiResult<T>>): ApiResult<T> | null {
  const [question] = useState(() => ask);
  const [answer, setAnswer] = useState<ApiResult<T> | null>(null);
  useEffect(() => {
    let current = true;
    void asAnswer(question).then((result) => {
      if (current) setAnswer(result);
    });
    return () => {
      current = false;
    };
  }, [question]);
  return answer;
}
