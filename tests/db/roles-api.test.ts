// Real tokens for the five roles, through our API and straight at Supabase
// (AC-3, 8 to 10, 19, 39, 41, 42). Needs "npm run accounts:test" and the dashboard setting
// that exposes only the api schema. It only reads the shared accounts.
import { beforeAll, describe, expect, test } from 'vitest';
import type { Home, Role } from '../../shared/api.ts';
import { HOMES, ROLE_HOME } from '../../shared/roles.ts';
import { api, dataApi, requireSharedAccounts, sharedSession, useSuite } from './helpers.ts';

const suite = useSuite();

const PEOPLE: { key: string; role: Role; name: string }[] = [
  { key: 'owner', role: 'super_admin', name: 'Test Owner' },
  { key: 'admin', role: 'admin', name: 'Test Admin' },
  { key: 'reception', role: 'receptionist', name: 'Test Reception' },
  { key: 'therapist', role: 'therapist', name: 'Test Therapist' },
  { key: 'customer', role: 'customer', name: 'Test Customer' },
];
const homes = Object.keys(HOMES) as Home[];
const pairs = PEOPLE.flatMap((person) => homes.map((home) => ({ ...person, home })));
const tokens = new Map<Role, string>();
const token = (role: Role) => tokens.get(role)!;

// One sign-in for each role, reused: sign-ins are limited.
beforeAll(async () => {
  await requireSharedAccounts(suite.db);
  for (const person of PEOPLE) tokens.set(person.role, (await sharedSession(person.key)).token);
});

test('the health check gets a real answer from the database (AC-3)', async () => {
  expect(await dataApi('rpc/health', { method: 'POST', body: {} })).toEqual({
    status: 200,
    body: true,
  });
  expect(await api('/api/health')).toEqual({ status: 200, body: { status: 'ok' } });
});

test.each(PEOPLE)('$role gets their own name and role', async ({ role, name }) => {
  expect(await api('/api/me', token(role))).toEqual({ status: 200, body: { name, role } });
});

describe('all 20 role and home pairs (AC-41, AC-42)', () => {
  test.each(pairs)('$role on $home, through our API', async ({ role, name, home }) => {
    const answer = await api(`/api/home/${home}`, token(role));
    if (HOMES[home].roles.includes(role)) {
      expect(answer).toEqual({ status: 200, body: { home, name, role } });
    } else {
      expect(answer.status).toBe(403);
      expect(answer.body).toMatchObject({ error: { code: 'forbidden' } });
      expect(JSON.stringify(answer.body)).not.toContain(name);
    }
  });

  test.each(pairs)('$role on $home, directly at Supabase', async ({ role, name, home }) => {
    const answer = await dataApi('rpc/get_home', {
      method: 'POST',
      token: token(role),
      body: { p_home: home },
    });
    if (HOMES[home].roles.includes(role)) {
      expect(answer).toEqual({ status: 200, body: { home, name, role } });
    } else {
      expect(answer.status).toBe(403);
      expect(answer.body).toMatchObject({ code: 'PT403', details: 'forbidden' });
    }
  });

  test('every role has one home page it may open', () => {
    for (const { role } of PEOPLE) expect(HOMES[ROLE_HOME[role]].roles).toContain(role);
  });
});

test.each(PEOPLE)('a null or nonsense home is refused to $role', async ({ role }) => {
  for (const home of [null, 'nonsense']) {
    const answer = await dataApi('rpc/get_home', {
      method: 'POST',
      token: token(role),
      body: { p_home: home },
    });
    expect(answer.status, String(home)).toBe(404);
    expect(answer.body).toMatchObject({ code: 'PT404' });
  }
});

test.each([
  ['no token', undefined],
  ['a bad token', 'not.a.token'],
])('%s is refused with 401', async (_name, bad) => {
  for (const path of ['/api/me', ...homes.map((home) => `/api/home/${home}`)]) {
    expect((await api(path, bad)).status, path).toBe(401);
  }
  const direct = await dataApi('rpc/get_me', { method: 'POST', token: bad, body: {} });
  expect(direct.status).toBe(401);
});

describe('direct access to the tables (AC-8, AC-9)', () => {
  // The filter matches no row, so nothing is harmed even if a table were open.
  const none = '00000000-0000-0000-0000-000000000000';
  const tables = [
    `profiles?id=eq.${none}`,
    `customers?user_id=eq.${none}`,
    `therapists?user_id=eq.${none}`,
  ];
  const callers: [string, Role | undefined][] = [
    ['no token', undefined],
    ...PEOPLE.map((p): [string, Role] => [p.role, p.role]),
  ];

  test.each(callers)('read, add, change and delete are refused: %s', async (_name, role) => {
    for (const path of tables) {
      for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
        for (const profile of ['api', 'public', 'app']) {
          const answer = await dataApi(path, {
            method,
            profile,
            token: role && token(role),
            body: method === 'POST' || method === 'PATCH' ? {} : undefined,
          });
          expect(answer.status, `${method} ${path} ${profile}`).toBeGreaterThanOrEqual(400);
        }
      }
    }
  });

  test.each(['public', 'app'])('only api is exposed: %s is refused', async (profile) => {
    const read = await dataApi('profiles', { profile, token: token('admin') });
    expect(read.body).toMatchObject({ code: 'PGRST106' });
    const call = await dataApi('rpc/get_me', {
      method: 'POST',
      profile,
      token: token('admin'),
      body: {},
    });
    expect(call.body).toMatchObject({ code: 'PGRST106' });
  });
});
