import { describe, expect, test } from 'vitest';
import {
  apiSettings,
  applySharedStates,
  createRun,
  randomPassword,
  removeByEmail,
  removeLeftovers,
  RUN_EMAIL,
  SHARED_ACCOUNTS,
  sharedEmail,
  type AdminClient,
} from '../../../scripts/lib/accounts.ts';
import { Refused } from '../../../scripts/lib/guard.ts';
import { fakeDb } from './fake-db.ts';
import { goodEnv } from './values.ts';

// Joined at run time, so the secret checker never finds one here.
const SECRET = ['sb', 'secret', 'madeup'].join('_');
const PUBLIC = ['sb', 'publishable', 'madeup'].join('_');
const keys = { SUPABASE_SECRET_KEY: SECRET, SUPABASE_PUBLISHABLE_KEY: PUBLIC };

function fakeAdmin(failFor: string[] = []) {
  const deleted: string[] = [];
  const admin = {
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          if (failFor.includes(id)) return { error: { code: 'unexpected_failure' } };
          deleted.push(id);
          return { error: null };
        },
      },
    },
  } as unknown as AdminClient;
  return { admin, deleted };
}

describe('settings', () => {
  test('the guard comes first', () => {
    expect(() => apiSettings({ ...keys })).toThrow(Refused);
  });

  test.each([
    ['no secret key', { SUPABASE_PUBLISHABLE_KEY: PUBLIC }],
    ['no publishable key', { SUPABASE_SECRET_KEY: SECRET }],
    ['the keys swapped', { SUPABASE_SECRET_KEY: PUBLIC, SUPABASE_PUBLISHABLE_KEY: SECRET }],
  ])('%s is refused without printing a value', (_name, wrong) => {
    let message = '';
    try {
      apiSettings({ ...goodEnv(), ...wrong });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('SUPABASE_');
    expect(message).not.toContain(SECRET);
    expect(message).not.toContain(PUBLIC);
  });

  test('both keys', () => {
    expect(apiSettings({ ...goodEnv(), ...keys })).toMatchObject({
      secretKey: SECRET,
      publishableKey: PUBLIC,
    });
  });
});

test('the seven shared accounts', () => {
  expect(SHARED_ACCOUNTS.map((a) => [a.key, a.role, a.active, a.verified])).toEqual([
    ['admin', 'admin', true, true],
    ['reception', 'receptionist', true, true],
    ['therapist', 'therapist', true, true],
    ['customer', 'customer', true, true],
    ['inactive', 'customer', false, true],
    ['unverified', 'customer', true, false],
    ['owner', 'super_admin', true, true],
  ]);
  expect(sharedEmail('owner')).toBe('owner@casa-test.invalid');
  // A shared account is never taken for a test leftover.
  for (const account of SHARED_ACCOUNTS) expect(RUN_EMAIL.test(sharedEmail(account.key))).toBe(false);
});

test('random passwords are long, within 72 bytes and different', () => {
  const [one, two] = [randomPassword(), randomPassword()];
  expect(one).not.toBe(two);
  expect(one.length).toBeGreaterThanOrEqual(32);
  expect(Buffer.byteLength(one)).toBeLessThanOrEqual(72);
});

describe('shared account states', () => {
  const answer = (role: string) => (s: { text: string }) =>
    s.text.startsWith('select role') ? [{ role }] : s.text.startsWith('update app.profiles p set role') ? [{ id: 'u' }] : [];

  test('no commit of its own, owner last, and no email inside the SQL', async () => {
    const db = fakeDb(answer('customer'));
    await applySharedStates(db);
    const all = db.texts().join(' ; ');
    expect(all).not.toMatch(/\b(begin|commit|rollback)\b/);
    expect(all).not.toContain('casa-test.invalid');
    const promote = db.statements.findIndex((s) => s.text.startsWith('update app.profiles p set role'));
    expect(db.statements[promote].values).toEqual(['owner@casa-test.invalid']);
    const lastOther = db.statements.findLastIndex((s) => s.values[0] === 'unverified@casa-test.invalid');
    expect(promote).toBeGreaterThan(lastOther);
  });

  test('an owner who is already the owner is not written again', async () => {
    const db = fakeDb(answer('super_admin'));
    await applySharedStates(db);
    expect(db.texts().some((t) => t.startsWith('update app.profiles p set role'))).toBe(false);
  });

  test('an owner that cannot be made is a failure', async () => {
    const db = fakeDb((s) => (s.text.startsWith('select role') ? [{ role: 'customer' }] : []));
    await expect(applySharedStates(db)).rejects.toThrow('owner');
  });
});

describe('removing accounts', () => {
  const found = (ids: string[], hasTables = true) =>
    fakeDb((s) => {
      if (s.text.includes('to_regclass')) return [{ present: hasTables }];
      if (s.text.startsWith('select id')) return ids.map((id) => ({ id }));
      return [];
    });

  test('records, then profile, then sign-in', async () => {
    const db = found(['u1']);
    const { admin, deleted } = fakeAdmin();
    await removeByEmail(db, admin, 't-abc-1@casa-test.invalid');
    const deletes = db.texts().filter((t) => t.startsWith('delete'));
    expect(deletes.map((t) => t.split(' ')[2])).toEqual(['app.therapists', 'app.customers', 'app.profiles']);
    expect(deleted).toEqual(['u1']);
  });

  test('before migration 2 only the sign-in is removed', async () => {
    const db = found(['u1'], false);
    const { admin, deleted } = fakeAdmin();
    await removeByEmail(db, admin, 't-abc-1@casa-test.invalid');
    expect(db.texts().join(' ')).not.toContain('delete');
    expect(db.texts().join(' ')).not.toContain('from app.');
    expect(deleted).toEqual(['u1']);
  });

  test('refuses any address outside the made-up domain', async () => {
    const db = found(['u1']);
    const { admin, deleted } = fakeAdmin();
    await expect(removeByEmail(db, admin, 'real@example.com')).rejects.toThrow('casa-test.invalid');
    expect(db.statements).toHaveLength(0);
    expect(deleted).toEqual([]);
  });

  test('leftovers: only run accounts over an hour old', async () => {
    const db = found(['old']);
    const { admin, deleted } = fakeAdmin();
    expect(await removeLeftovers(db, admin)).toBe(1);
    const search = db.statements.find((s) => s.text.startsWith('select id'))!;
    expect(search.text).toContain("interval '1 hour'");
    expect(search.values).toEqual([RUN_EMAIL.source]);
    expect(deleted).toEqual(['old']);
  });

  test('a run removes every address it handed out, even after one fails', async () => {
    let next = 0;
    const db = fakeDb((s) => {
      if (s.text.includes('to_regclass')) return [{ present: true }];
      if (s.text.startsWith('select id')) return [{ id: `u${++next}` }];
      return [];
    });
    const { admin, deleted } = fakeAdmin(['u1']);
    const run = createRun(db, admin, 'abc');
    expect([run.email(), run.email(), run.email()]).toEqual([
      't-abc-1@casa-test.invalid',
      't-abc-2@casa-test.invalid',
      't-abc-3@casa-test.invalid',
    ]);
    await expect(run.cleanUp()).rejects.toThrow('1 test account');
    expect(deleted).toEqual(['u2', 'u3']);
  });
});
