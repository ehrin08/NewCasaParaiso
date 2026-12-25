// The catalogue through our own Worker against casa-test (design 0004, section 6): the
// database's refusals arrive as the API's own. The items are really saved, and removed by
// the clean-up.
import { beforeAll, expect, test } from 'vitest';
import type { Catalogue, CatalogueAddon, CatalogueService } from '../../shared/api.ts';
import { fingerprint } from './catalogue.ts';
import { api, requireSharedAccounts, sharedSession, useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
let reception: string;
let others: Awaited<ReturnType<typeof fingerprint>>;
let extra: CatalogueAddon;
let pack: CatalogueService;
let oldVersion: number;

beforeAll(async () => {
  await requireSharedAccounts(suite.db);
  others = await fingerprint(suite.db, { withoutTestItems: true });
  admin = (await sharedSession('admin')).token;
  reception = (await sharedSession('reception')).token;
});

const post = (path: string, body: unknown, token = admin) =>
  api(`/api/admin/${path}`, token, { method: 'POST', body });
const put = (path: string, body: unknown, token = admin) =>
  api(`/api/admin/${path}`, token, { method: 'PUT', body });

const addonFields = () => ({
  name: extra.name,
  description: extra.description,
  priceCentavos: extra.priceCentavos,
  durationMinutes: extra.durationMinutes,
});
const serviceFields = () => ({
  name: pack.name,
  description: pack.description,
  priceCentavos: pack.priceCentavos,
  priceIsFrom: pack.priceIsFrom,
  durationMinutes: pack.durationMinutes,
  includesVipRoom: pack.includesVipRoom,
  includedAddonIds: pack.includedAddonIds,
});
const refused = (status: number, code: string, more: object = {}) => ({
  status,
  body: { error: expect.objectContaining({ code, ...more }) },
});

// These run in order: each one builds on the item the one before left.
test('adding answers 201 with the new item', async () => {
  const name = suite.itemName('Worker extra');
  const addon = await post('addons', {
    category: 'massage',
    name,
    description: null,
    priceCentavos: 20000,
    durationMinutes: 0,
  });
  expect(addon).toMatchObject({ status: 201, body: { name, version: 1, isActive: false } });
  extra = addon.body as CatalogueAddon;

  const packName = suite.itemName('Worker pack');
  const service = await post('services', {
    category: 'massage',
    name: packName,
    description: 'line one\nline two',
    priceCentavos: 64950,
    priceIsFrom: false,
    durationMinutes: 60,
    includesVipRoom: false,
    includedAddonIds: [],
  });
  expect(service).toMatchObject({
    status: 201,
    body: { name: packName, priceCentavos: 64950, version: 1, includedAddonIds: [] },
  });
  pack = service.body as CatalogueService;
});

test('switching and editing answer 200, and the catalogue shows the result', async () => {
  const on = await put(`addons/${extra.id}/active`, { version: extra.version, isActive: true });
  expect(on).toMatchObject({ status: 200, body: { isActive: true, version: 2 } });
  extra = on.body as CatalogueAddon;

  oldVersion = pack.version;
  const edited = await put(`services/${pack.id}`, {
    ...serviceFields(),
    priceCentavos: 70000,
    includedAddonIds: [extra.id],
    version: pack.version,
  });
  expect(edited).toMatchObject({
    status: 200,
    body: { priceCentavos: 70000, includedAddonIds: [extra.id], version: 2 },
  });
  pack = edited.body as CatalogueService;

  const switched = await put(`services/${pack.id}/active`, {
    version: pack.version,
    isActive: true,
  });
  expect(switched).toMatchObject({ status: 200, body: { isActive: true, version: 3 } });
  pack = switched.body as CatalogueService;

  const all = await api('/api/admin/catalogue', admin);
  expect(all.status).toBe(200);
  expect((all.body as Catalogue).services).toContainEqual(pack);
});

test('an old version is answered 409 stale', async () => {
  const answer = await put(`services/${pack.id}`, { ...serviceFields(), version: oldVersion });
  expect(answer).toMatchObject(refused(409, 'stale'));
});

test('an add-on in a switched-on package is answered 409 addon_in_use with its name', async () => {
  const answer = await put(`addons/${extra.id}/active`, {
    version: extra.version,
    isActive: false,
  });
  expect(answer).toMatchObject(refused(409, 'addon_in_use', { names: [pack.name] }));
});

test('a wait for the catalogue lock is answered 503 unavailable, and writes nothing', async () => {
  const before = await fingerprint(suite.db);
  await suite.db.query('begin');
  try {
    await suite.db.query('select app.lock_catalogue()');
    const answer = await put(`addons/${extra.id}`, {
      ...addonFields(),
      priceCentavos: 1,
      version: extra.version,
    });
    expect(answer).toMatchObject(refused(503, 'unavailable'));
  } finally {
    await suite.db.query('rollback');
  }
  expect(await fingerprint(suite.db)).toEqual(before);
});

test('a receptionist is answered 403, with no data, and nothing changes', async () => {
  const before = await fingerprint(suite.db);
  const answers = [
    await api('/api/admin/catalogue', reception),
    await post(
      'addons',
      { ...addonFields(), name: suite.itemName('Refused'), category: 'massage' },
      reception,
    ),
    await put(`services/${pack.id}`, { ...serviceFields(), version: pack.version }, reception),
    await put(`services/${pack.id}/active`, { version: pack.version, isActive: false }, reception),
  ];
  for (const answer of answers) {
    expect(answer).toMatchObject(refused(403, 'forbidden'));
    expect(JSON.stringify(answer.body)).not.toContain(pack.name);
  }
  expect(await fingerprint(suite.db)).toEqual(before);
});

test('no other item was touched', async () => {
  expect(await fingerprint(suite.db, { withoutTestItems: true })).toEqual(others);
});
