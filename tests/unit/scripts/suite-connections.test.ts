// The database tests use two connections, so that a test that was stopped half way can
// never have its open transaction committed (tests/db/helpers.ts).
import { describe, expect, test } from 'vitest';
import { removeTestItems } from '../../../scripts/lib/catalogue-cleanup.ts';
import {
  closeOnce,
  closeSuite,
  dropIfAbandoned,
  inTransaction,
} from '../../../scripts/lib/suite-connections.ts';

const failure = (code: string) => Object.assign(new Error(code), { code });

/** Answers as Postgres does about transactions, and records what reached it. */
function fakeClient() {
  const log: string[] = [];
  const client = {
    log,
    open: false,
    ended: 0,
    async query(text: string) {
      if (client.ended) throw new Error('Client was closed');
      log.push(text.replace(/\s+/g, ' ').trim());
      if (text === 'begin') client.open = true;
      if (text === 'commit' || text === 'rollback') client.open = false;
      if (text.startsWith('savepoint') && !client.open) throw failure('25P01');
      const rows: Record<string, unknown>[] = text.includes('to_regclass')
        ? [{ present: true }]
        : [];
      return { rows, rowCount: rows.length };
    },
    async end() {
      client.ended += 1;
    },
  };
  return client;
}

describe('inTransaction', () => {
  test('tells an open transaction from none, and sends nothing that ends one', async () => {
    const client = fakeClient();
    expect(await inTransaction(client)).toBe(false);
    await client.query('begin');
    expect(await inTransaction(client)).toBe(true);
    expect(client.log).not.toContain('commit');
    expect(client.log).not.toContain('rollback');
  });

  test('an aborted transaction is still open, and another error is not hidden', async () => {
    const throws = (code: string) => ({
      query: async () => {
        throw failure(code);
      },
    });
    expect(await inTransaction(throws('25P02'))).toBe(true);
    await expect(inTransaction(throws('08006'))).rejects.toMatchObject({ code: '08006' });
  });
});

test('after a stalled test, no commit reaches the test connection', async () => {
  const testDb = fakeClient();
  const keeper = fakeClient();
  // A test begins, deletes, and is left waiting.
  await testDb.query('begin');
  await testDb.query('delete from app.services');

  await closeSuite({
    closeTest: closeOnce(testDb),
    cleanUps: [() => removeTestItems(keeper, { startedAt: new Date() })],
    keeper: async () => keeper.end(),
  });

  expect(testDb.log).toEqual(['begin', 'delete from app.services']);
  expect(testDb.ended).toBe(1);
  expect(keeper.log).toContain('commit');
  expect(keeper.ended).toBe(1);
  // The stalled test wakes up and finds its connection gone.
  await expect(testDb.query('commit')).rejects.toThrow('closed');
});

test('a failed clean-up still runs the others, closes the keeper and is reported', async () => {
  const done: string[] = [];
  await expect(
    closeSuite({
      closeTest: async () => void done.push('test connection'),
      cleanUps: [
        async () => {
          throw new Error('items');
        },
        async () => void done.push('accounts'),
      ],
      keeper: async () => void done.push('keeper'),
    }),
  ).rejects.toThrow('items');
  expect(done).toEqual(['test connection', 'accounts', 'keeper']);
});

describe('after each test', () => {
  test('a connection with nothing open is left alone', async () => {
    const client = fakeClient();
    await dropIfAbandoned(client, closeOnce(client), false);
    expect(client.ended).toBe(0);
  });

  test.each([
    ['a transaction left open', true, false],
    ['a timed-out test', false, true],
  ])('%s ends the connection, once', async (_name, open, timedOut) => {
    const client = fakeClient();
    if (open) await client.query('begin');
    const close = closeOnce(client);
    await dropIfAbandoned(client, close, timedOut);
    await close();
    expect(client.ended).toBe(1);
    expect(client.log).not.toContain('commit');
  });

  test('a connection that does not answer is ended', async () => {
    let ended = false;
    await dropIfAbandoned(
      { query: () => new Promise<never>(() => {}) },
      async () => void (ended = true),
      false,
      10,
    );
    expect(ended).toBe(true);
  });
});
