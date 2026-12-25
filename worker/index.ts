// The API: design 0003, section 3. The Worker holds no secret key and decides nothing
// about roles. The database functions check the token, the account and the role.
import { Hono, type Context } from 'hono';
import type { HealthResponse, Home, HomeResponse, MeResponse, Role } from '../shared/api.ts';
import { HOMES, ROLE_HOME } from '../shared/roles.ts';
import { API_HEADERS } from '../shared/security-headers.ts';
import { errorResponse, ROUTES } from './errors.ts';
import { callApiFunction, type Bindings } from './supabase.ts';

const app = new Hono<{ Bindings: Bindings }>();

app.use('*', async (c, next) => {
  await next();
  for (const [name, value] of Object.entries(API_HEADERS)) c.res.headers.set(name, value);
});

/** The token of an `Authorization: Bearer` header, if it has the characters a token may have. */
function bearerToken(c: Context): string | undefined {
  return /^Bearer +([A-Za-z0-9._~+/-]+=*)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
}

/** The name and role from a database answer, or null if it is not what was promised. */
function readPerson(data: unknown): MeResponse | null {
  const { name, role } = (data ?? {}) as { name?: unknown; role?: unknown };
  if (typeof name !== 'string') return null;
  if (typeof role !== 'string' || !Object.hasOwn(ROLE_HOME, role)) return null;
  return { name, role: role as Role };
}

function readHome(data: unknown, asked: string): HomeResponse | null {
  const person = readPerson(data);
  const { home } = (data ?? {}) as { home?: unknown };
  if (!person || home !== asked || !Object.hasOwn(HOMES, asked)) return null;
  return { home: home as Home, ...person };
}

app.get(ROUTES.health, async (c) => {
  const result = await callApiFunction(c.env, 'health');
  // Only a real `true` counts. Everything else means the service is not available.
  if (!result.ok || result.data !== true) return errorResponse(c, 'unavailable');
  return c.json<HealthResponse>({ status: 'ok' });
});

app.get(ROUTES.me, async (c) => {
  const token = bearerToken(c);
  if (!token) return errorResponse(c, 'unauthenticated');

  const result = await callApiFunction(c.env, 'get_me', {}, token);
  // "Not found" is not an answer this address has.
  if (!result.ok) return errorResponse(c, result.code === 'not_found' ? 'internal' : result.code);

  const person = readPerson(result.data);
  return person ? c.json(person) : errorResponse(c, 'internal');
});

app.get(ROUTES.home, async (c) => {
  const token = bearerToken(c);
  if (!token) return errorResponse(c, 'unauthenticated');

  // Passed on unchecked: the database refuses a wrong name, for every role.
  const asked = c.req.param('home');
  const result = await callApiFunction(c.env, 'get_home', { p_home: asked }, token);
  if (!result.ok) return errorResponse(c, result.code);

  const home = readHome(result.data, asked);
  return home ? c.json(home) : errorResponse(c, 'internal');
});

app.notFound((c) => errorResponse(c, 'not_found'));

// The error itself is not logged: its text can hold addresses or personal data.
app.onError((_error, c) => errorResponse(c, 'internal'));

export default app;
