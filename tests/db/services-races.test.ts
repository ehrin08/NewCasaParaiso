// Two saves at once (design 0004, sections 2 and 11; C-21, C-28, R18). Connection A is the
// database connection, holding its save in an open transaction. B is the data API, on
// another connection, and must wait for A.
import { setTimeout as wait } from 'node:timers/promises';
import { beforeAll, describe, expect, test } from 'vitest';
import type { CatalogueAddon, CatalogueService } from '../../shared/api.ts';
import {
  changeService,
  fingerprint,
  newAddon,
  newService,
  rpc,
  saved,
  saveService,
  setAddonActive,
  sharedId,
} from './catalogue.ts';
import { sharedSession, useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
let token: string;
let others: Awaited<ReturnType<typeof fingerprint>>;

beforeAll(async () => {
  admin = await sharedId(suite.db, 'admin');
  ({ token } = await sharedSession('admin'));
  others = await fingerprint(suite.db, { withoutTestItems: true });
});

/** Returns once someone is waiting for the catalogue lock. */
async function untilWaiting() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const { rows } = await suite.db.query(
      `select 1 from pg_locks
       where locktype = 'advisory' and classid = 0 and objid = 724012 and not granted`,
    );
    if (rows.length > 0) return;
    await wait(20);
  }
  throw new Error('The second save did not wait for the lock.');
}

/** A saves and holds the lock, B starts and waits, A commits, B answers. */
async function race<T>(first: () => Promise<unknown>, second: () => Promise<T>): Promise<T> {
  await suite.db.query('begin');
  let answer: Promise<T> | undefined;
  try {
    await suite.db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: admin, role: 'authenticated' }),
    ]);
    await first();
    answer = second();
    await untilWaiting();
    await suite.db.query('commit');
  } catch (error) {
    await suite.db.query('rollback');
    await answer?.catch(() => {});
    throw error;
  }
  return answer;
}

const refused = (details: string) => ({
  status: 409,
  body: expect.objectContaining({ code: 'PT409', details }),
});

const count = async (name: string) =>
  (await suite.db.query('select 1 from app.services where lower(name) = lower($1)', [name])).rows
    .length;

async function switchedOnAddon(label: string) {
  const made = await saved<CatalogueAddon>('save_addon', token, newAddon(suite.itemName(label)));
  return saved<CatalogueAddon>('set_addon_active', token, {
    p_id: made.id,
    p_version: made.version,
    p_is_active: true,
  });
}

async function switchedOnPackage(label: string) {
  const made = await saved<CatalogueService>(
    'save_service',
    token,
    newService(suite.itemName(label)),
  );
  return saved<CatalogueService>('set_service_active', token, {
    p_id: made.id,
    p_version: made.version,
    p_is_active: true,
  });
}

test('the same new name twice leaves one item (C-21)', async () => {
  const name = suite.itemName('Race');
  const answer = await race(
    () => saveService(suite.db, newService(name)),
    () => rpc('save_service', token, newService(name.toUpperCase())),
  );
  expect(answer).toEqual(refused('name_taken'));
  expect(await count(name)).toBe(1);
});

test('the same item twice: the second is stale (C-28)', async () => {
  const item = await saved<CatalogueService>(
    'save_service',
    token,
    newService(suite.itemName('Twice')),
  );
  const answer = await race(
    () => saveService(suite.db, changeService(item, { p_price_centavos: 100 })),
    () => rpc('save_service', token, changeService(item, { p_price_centavos: 200 })),
  );
  expect(answer).toEqual(refused('stale'));
  const { rows } = await suite.db.query('select price::text as price from app.services where id = $1', [
    item.id,
  ]);
  expect(rows[0].price).toBe('1.00');
});

describe('switching an add-on off while it is being included (R18)', () => {
  test('switching off first: the include is refused', async () => {
    const extra = await switchedOnAddon('Off first');
    const pack = await switchedOnPackage('Off first');
    const answer = await race(
      () => setAddonActive(suite.db, extra, false),
      () => rpc('save_service', token, changeService(pack, { p_included_addon_ids: [extra.id] })),
    );
    expect(answer).toEqual(refused('addon_unavailable'));
  });

  test('including first: switching off is refused', async () => {
    const extra = await switchedOnAddon('Include first');
    const pack = await switchedOnPackage('Include first');
    const answer = await race(
      () => saveService(suite.db, changeService(pack, { p_included_addon_ids: [extra.id] })),
      () =>
        rpc('set_addon_active', token, {
          p_id: extra.id,
          p_version: extra.version,
          p_is_active: false,
        }),
    );
    expect(answer).toEqual(refused('addon_in_use'));
  });
});

test('a wait of more than 3 seconds ends, and nothing is written', async () => {
  const name = suite.itemName('Timeout');
  await suite.db.query('begin');
  try {
    await suite.db.query('select app.lock_catalogue()');
    const answer = await rpc('save_service', token, newService(name));
    expect(answer).toMatchObject({ status: 500, body: { code: '55P03' } });
  } finally {
    await suite.db.query('rollback');
  }
  expect(await count(name)).toBe(0);
});

test('no other item was touched', async () => {
  expect(await fingerprint(suite.db, { withoutTestItems: true })).toEqual(others);
});
