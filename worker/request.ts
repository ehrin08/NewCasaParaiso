// What a request carries in: design 0004, section 6, "Rules for every request that writes".
// Attach requireToken, requireJson and limitBody, in this order, to each writing route by
// name, then read the body with readObject. CORS headers are never added to /api.
import type { Context, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { errorResponse } from './errors.ts';

const BODY_LIMIT_BYTES = 16 * 1024;

/** The token of an `Authorization: Bearer` header, if it has the characters a token may have. */
export function bearerToken(c: Context): string | undefined {
  return /^Bearer +([A-Za-z0-9._~+/-]+=*)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
}

/** The id in the address: a plain positive whole number that JavaScript holds exactly. */
export function readId(c: Context): number | null {
  const text = c.req.param('id') ?? '';
  const id = Number(text);
  return /^[1-9]\d*$/.test(text) && Number.isSafeInteger(id) ? id : null;
}

export const requireToken: MiddlewareHandler = async (c, next) => {
  if (!bearerToken(c)) return errorResponse(c, 'unauthenticated');
  await next();
};

export const requireJson: MiddlewareHandler = async (c, next) => {
  const type = c.req.header('Content-Type') ?? '';
  if (!/^application\/json(\s*;\s*charset=[^\s;]+)?$/i.test(type)) {
    return errorResponse(c, 'bad_request');
  }
  await next();
};

// Our own answer: the default one is plain text, not the error shape.
export const limitBody: MiddlewareHandler = bodyLimit({
  maxSize: BODY_LIMIT_BYTES,
  onError: (c) => errorResponse(c, 'bad_request'),
});

/** The body as a JSON object holding only these keys, or null. */
export async function readObject(
  c: Context,
  keys: ReadonlySet<string>,
): Promise<Record<string, unknown> | null> {
  let body: unknown;
  try {
    body = JSON.parse(await c.req.text());
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  // Own keys against a Set: `__proto__` and `constructor` do not get through.
  if (!Object.keys(body).every((key) => keys.has(key))) return null;
  return body as Record<string, unknown>;
}
