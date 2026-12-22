import { describe, expect, test } from 'vitest';
import { promoteToSuperAdmin, superAdminStep } from '../../../scripts/lib/super-admin.ts';
import { fakeDb } from './fake-db.ts';

const EMAIL = 'someone@casa-test.invalid';
const starts = (text: string) => (statement: { text: string }) => statement.text.startsWith(text);

describe('the work, without a commit', () => {
  test('one match: the role is set and the customer record removed', async () => {
    const db = fakeDb((s) => (starts('update')(s) ? [{ id: 'u1' }] : []));
    expect(await promoteToSuperAdmin(db, `  ${EMAIL} `)).toBe(1);
    expect(db.statements[0].values).toEqual([EMAIL]);
    expect(db.statements[0].text).toContain('email_confirmed_at is not null');
    expect(db.statements[0].text).toContain('is_active is true');
    expect(db.statements[1].text).toMatch(/^delete from app\.customers/);
    expect(db.statements[1].values).toEqual(['u1']);
    expect(db.texts().join(' ')).not.toMatch(/begin|commit|rollback/);
    expect(db.texts().join(' ')).not.toContain(EMAIL);
  });

  test('no match: nothing is deleted', async () => {
    const db = fakeDb();
    expect(await promoteToSuperAdmin(db, EMAIL)).toBe(0);
    expect(db.statements).toHaveLength(1);
  });
});

describe('the step, in its own transaction', () => {
  test('commits when exactly one account changed', async () => {
    const db = fakeDb((s) => (starts('update')(s) ? [{ id: 'u1' }] : []));
    expect(await superAdminStep(db, EMAIL)).toEqual({ changed: true, message: '1 account changed.' });
    expect(db.texts().at(0)).toBe('begin');
    expect(db.texts().at(-1)).toBe('commit');
  });

  test.each([
    ['none', []],
    ['two', [{ id: 'u1' }, { id: 'u2' }]],
  ])('rolls back when %s would change', async (_name, rows) => {
    const db = fakeDb((s) => (starts('update')(s) ? rows : []));
    expect(await superAdminStep(db, EMAIL)).toEqual({ changed: false, message: '0 accounts changed.' });
    expect(db.texts().at(-1)).toBe('rollback');
    expect(db.texts()).not.toContain('commit');
  });

  test('a second owner is refused by the index, and rolled back', async () => {
    const violation = Object.assign(new Error(`Key (role) ${EMAIL}`), {
      code: '23505',
      constraint: 'profiles_one_super_admin',
    });
    const db = fakeDb((s) => (starts('update')(s) ? violation : []));
    expect(await superAdminStep(db, EMAIL)).toEqual({
      changed: false,
      message: 'There is already an owner account.',
    });
    expect(db.texts().at(-1)).toBe('rollback');
  });

  test('any other error is passed on after a rollback', async () => {
    const db = fakeDb((s) => (starts('update')(s) ? new Error('boom') : []));
    await expect(superAdminStep(db, EMAIL)).rejects.toThrow('boom');
    expect(db.texts().at(-1)).toBe('rollback');
  });

  test('an empty email changes nothing and touches nothing', async () => {
    const db = fakeDb();
    expect((await superAdminStep(db, '   ')).message).toBe('0 accounts changed.');
    expect(db.statements).toHaveLength(0);
  });
});
