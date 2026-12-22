import { Hono } from 'hono';
import type { ApiError } from '../shared/api.ts';

// Capital letters and digits without look-alikes (no 0, O, 1, I). 32 of them,
// so a random byte maps to them evenly.
const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length]).join('');
}

const app = new Hono();

app.notFound((c) => {
  const reference = newReference();
  const body: ApiError = {
    error: { code: 'not_found', message: 'We could not find that page.', reference },
  };
  // No path here: an address can carry personal data.
  console.log(
    JSON.stringify({ reference, time: new Date().toISOString(), status: 404, code: 'not_found' }),
  );
  return c.json(body, 404, { 'X-Reference-Code': reference });
});

export default app;
