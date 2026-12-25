// The only code that deletes catalogue items, so what it sends is checked here.
import { describe, expect, test } from 'vitest';
import { removeTestItems, TEST_ITEM } from '../../../scripts/lib/catalogue-cleanup.ts';
import { fakeDb } from './fake-db.ts';

const noTransaction = Object.assign(new Error('no transaction'), { code: '25P01' });

function db({ open = false, present = true, joined = false } = {}) {
  return fakeDb(({ text }) => {
    if (text.startsWith('savepoint')) return open ? [] : noTransaction;
    if (text.includes('to_regclass')) return [{ present }];
    if (text.startsWith('select id from app.services')) return [{ id: '1' }];
    if (text.startsWith('select id from app.addons')) return [{ id: '2' }];
    if (text.startsWith('select 1')) return joined ? [{}] : [];
    return [];
  });
}

const writes = (texts: string[]) => texts.filter((t) => /^(begin|commit|rollback|delete)/.test(t));
const startedAt = new Date();

test('removes only test items, by id, in one transaction', async () => {
  const fake = db();
  expect(await removeTestItems(fake, { startedAt })).toBe(2);
  expect(writes(fake.texts()).map((t) => t.split(' where ')[0])).toEqual([
    'begin',
    'delete from app.catalogue_changes',
    'delete from app.service_included_addons',
    'delete from app.services',
    'delete from app.addons',
    'commit',
  ]);
  const picked = fake.statements.filter((s) => s.text.startsWith('select id'));
  for (const statement of picked) {
    expect(statement.values).toEqual([TEST_ITEM, startedAt]);
    expect(statement.text).toContain('created_at < $2');
  }
});

test('refuses to start inside an open transaction, and sends nothing that ends it', async () => {
  const fake = db({ open: true });
  await expect(removeTestItems(fake, { startedAt })).rejects.toThrow('already open');
  expect(writes(fake.texts())).toEqual([]);
});

test('a link between a test item and a real one removes nothing', async () => {
  const fake = db({ joined: true });
  await expect(removeTestItems(fake, { startedAt })).rejects.toThrow('a person must look');
  expect(writes(fake.texts())).toEqual(['begin', 'rollback']);
});

test('before the tables exist there is nothing to remove', async () => {
  const fake = db({ present: false });
  expect(await removeTestItems(fake, { startedAt })).toBe(0);
  expect(writes(fake.texts())).toEqual([]);
});

test('a run id that is not one is refused before anything is sent', async () => {
  const fake = db();
  await expect(removeTestItems(fake, { startedAt, run: '.*' })).rejects.toThrow('run id');
  expect(fake.statements).toEqual([]);
});

describe('what counts as a test item', () => {
  const pattern = new RegExp(TEST_ITEM);
  test.each(['t-3f9a0c1b2d-4', 't-3f9a0c1b2d-4-test-massage'])('%s', (slug) => {
    expect(pattern.test(slug)).toBe(true);
  });
  test.each(['vip-room', 'back-massage-30', 't-shirt-1', 'a-t-3f9a0c1b2d-4'])('not %s', (slug) => {
    expect(pattern.test(slug)).toBe(false);
  });
});
