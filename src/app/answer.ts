import type { ApiResult } from '../auth/api.ts';
import { newReference } from '../auth/errors.ts';

/** A question that rejects, which should not happen, shows the internal error page. */
export function asAnswer<T>(ask: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
  return ask().catch((): ApiResult<T> => ({ kind: 'internal', reference: newReference() }));
}
