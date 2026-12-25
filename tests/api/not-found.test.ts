import { expect, test } from 'vitest';
import type { ApiError } from '../../shared/api.ts';
import app from '../../worker/index.ts';

test('an unknown API address answers 404 in the contract shape', async () => {
  const response = await app.request('/api/anything');
  const body = (await response.json()) as ApiError;

  expect(response.status).toBe(404);
  expect(body).toEqual({
    error: {
      code: 'not_found',
      message: 'We could not find that page.',
      reference: expect.stringMatching(/^[A-HJ-NP-Z2-9]{8}$/),
    },
  });
  expect(response.headers.get('X-Reference-Code')).toBe(body.error.reference);
});
