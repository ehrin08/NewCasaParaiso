// The only code that deletes dated changes and their history, and the comparison that shows
// the spa's real hours were left alone, so what they send is checked here.
import { describe, expect, test } from 'vitest';
import {
  assertSameHours,
  realHours,
  removeTestHours,
  TEST_REASON,
} from '../../../scripts/lib/hours-cleanup.ts';
import { fakeDb } from './fake-db.ts';

const noTransaction = Object.assign(new Error('no transaction'), { code: '25P01' });

interface Fake {
  open?: boolean;
  present?: boolean;
  /** Some change, or its history, is by someone who is not a test account. */
  realPerson?: boolean;
  /** Something is still there after the deletes. */
  left?: boolean;
  fails?: string;
}

function db({ open = false, present = true, realPerson = false, left = false, fails }: Fake = {}) {
  return fakeDb(({ text }) => {
    if (fails && text.startsWith(fails)) return new Error('broken');
    if (text.startsWith('savepoint')) return open ? [] : noTransaction;
    if (text.includes('to_regclass')) return [{ present }];
    if (text.startsWith('select id from app.operating_hour_rules')) return [{ id: '7' }];
    // Change 8 was already removed by a test: only its history knows it.
    if (text.startsWith('select id, rule_id from app.hours_history')) {
      return [
        { id: '31', rule_id: '7' },
        { id: '32', rule_id: '8' },
      ];
    }
    if (text.startsWith('select 1 from (')) return realPerson ? [{}] : [];
    if (text.startsWith('select 1 from app.operating_hour_rules')) return left ? [{}] : [];
    return [];
  });
}

const writes = (texts: string[]) =>
  texts.filter((t) => /^(begin|commit|rollback|delete|update|insert|truncate)/.test(t));
const startedAt = new Date();

describe('removing test changes', () => {
  test('one transaction under the hours lock: changes first, then their history', async () => {
    const fake = db();
    expect(await removeTestHours(fake, { startedAt })).toBe(2);
    const texts = fake.texts();
    expect(writes(texts).map((t) => t.split(' where ')[0])).toEqual([
      'begin',
      'delete from app.operating_hour_rules',
      'delete from app.hours_history',
      'commit',
    ]);
    expect(texts[texts.indexOf('begin') + 1]).toBe('select app.lock_hours()');
    const sent = (start: string) => fake.statements.find((s) => s.text.startsWith(start))!;
    expect(sent('delete from app.operating_hour_rules').values).toEqual([['7']]);
    // The history by the ids of both changes, and by the rows the reason found.
    expect(sent('delete from app.hours_history').values).toEqual([
      ['7', '8'],
      ['31', '32'],
    ]);
  });

  test('picks by the test reason and the time made', async () => {
    const fake = db();
    await removeTestHours(fake, { startedAt });
    const picked = fake.statements.filter((s) => /^select id(, rule_id)? from/.test(s.text));
    expect(picked).toHaveLength(2);
    for (const statement of picked) {
      expect(statement.values).toEqual([TEST_REASON, startedAt]);
      expect(statement.text).toMatch(/created_at'?\)?(::timestamptz)? < \$2/);
    }
  });

  test('its own run only: that run, made since it started', async () => {
    const fake = db();
    await removeTestHours(fake, { startedAt, run: '0123456789' });
    const picked = fake.statements.filter((s) => /^select id(, rule_id)? from/.test(s.text));
    for (const statement of picked) {
      expect(statement.values).toEqual(['^t-0123456789-[0-9]+( |$)', startedAt]);
      expect(statement.text).toMatch(/created_at'?\)?(::timestamptz)? >= \$2/);
    }
  });

  test('a change made by a real person stops it, and nothing is deleted', async () => {
    const fake = db({ realPerson: true });
    await expect(removeTestHours(fake, { startedAt })).rejects.toThrow('a person must look');
    expect(writes(fake.texts())).toEqual(['begin', 'rollback']);
    const check = fake.statements.find((s) => s.text.startsWith('select 1 from ('))!;
    expect(check.text).toContain('created_by');
    expect(check.text).toContain("details ->> 'created_by'");
    expect(check.text).toContain("'%@casa-test.invalid'");
    // No profile at all counts as a real person.
    expect(check.text).toContain('p.email is null');
  });

  test('refuses to start inside an open transaction, and sends nothing that ends it', async () => {
    const fake = db({ open: true });
    await expect(removeTestHours(fake, { startedAt })).rejects.toThrow('already open');
    expect(writes(fake.texts())).toEqual([]);
  });

  test('anything left in either table rolls the whole removal back', async () => {
    const fake = db({ left: true });
    await expect(removeTestHours(fake, { startedAt })).rejects.toThrow('still there');
    expect(writes(fake.texts()).at(-1)).toBe('rollback');
    expect(writes(fake.texts())).not.toContain('commit');
    const check = fake.statements.find((s) =>
      s.text.startsWith('select 1 from app.operating_hour_rules'),
    )!;
    expect(check.text).toContain('app.hours_history');
  });

  test('a failed delete is rolled back', async () => {
    const fake = db({ fails: 'delete from app.hours_history' });
    await expect(removeTestHours(fake, { startedAt })).rejects.toThrow('broken');
    expect(writes(fake.texts()).at(-1)).toBe('rollback');
  });

  test('before the tables exist there is nothing to remove', async () => {
    const fake = db({ present: false });
    expect(await removeTestHours(fake, { startedAt })).toBe(0);
    expect(writes(fake.texts())).toEqual([]);
  });

  test('a run id that is not one is refused before anything is sent', async () => {
    const fake = db();
    await expect(removeTestHours(fake, { startedAt, run: '.*' })).rejects.toThrow('run id');
    expect(fake.statements).toEqual([]);
  });

  test.each([
    ['t-3f9a0c1b2d-4', true],
    ['t-3f9a0c1b2d-4 Closed for a test', true],
    ['t-3f9a0c1b2d-4x', false],
    ['Closed t-3f9a0c1b2d-4', false],
    ['Holiday', false],
  ])('is "%s" a test reason: %s', (reason, expected) => {
    expect(new RegExp(TEST_REASON).test(reason)).toBe(expected);
  });
});

describe('the real hours', () => {
  const rows = () =>
    fakeDb(({ text }) => {
      if (text.includes('to_regclass')) return [{ present: true }];
      if (text.includes('from app.settings')) return [{ row: 'settings' }];
      if (text.includes('from app.operating_hour_rules')) return [{ row: 'rule' }];
      return [{ row: 'history' }];
    });

  test('the settings row, and every change and history row that is not a test', async () => {
    const fake = rows();
    expect(await realHours(fake)).toEqual({
      settings: ['settings'],
      rules: ['rule'],
      history: ['history'],
    });
    const [settings, rules, history] = fake.statements.slice(1).map((s) => s.text);
    expect(settings).not.toContain('where');
    expect(rules).toContain(`where t.reason !~ '${TEST_REASON}'`);
    // Rows of the usual hours have no reason, and must stay in.
    expect(history).toContain(
      `where coalesce(t.details ->> 'reason' !~ '${TEST_REASON}', true)`,
    );
    expect(writes(fake.texts())).toEqual([]);
  });

  test('empty before the tables exist', async () => {
    const fake = fakeDb(() => [{ present: false }]);
    expect(await realHours(fake)).toEqual({ settings: [], rules: [], history: [] });
    expect(fake.statements).toHaveLength(1);
  });

  const same = { settings: ['a'], rules: ['b'], history: ['c'] };

  test('the same is accepted', () => {
    expect(() => assertSameHours(same, structuredClone(same))).not.toThrow();
  });

  test.each(['settings', 'rules', 'history'] as const)('a difference in %s fails loudly', (part) => {
    expect(() => assertSameHours(same, { ...same, [part]: [] })).toThrow(
      `THE REAL HOURS ON casa-test CHANGED DURING THE TESTS (${part})`,
    );
  });
});
