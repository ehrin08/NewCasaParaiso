// The starting list (C-1 to C-4; design 0004, sections 4 and 11). This test empties the
// real catalogue tables, so it must not be able to commit: the file is checked before
// anything is deleted, everything runs inside asRole(...), which always rolls back, and
// the rows are compared afterwards.
import { expect, test } from 'vitest';
import type { Catalogue, Category } from '../../shared/api.ts';
import {
  changeAddon,
  changeService,
  fingerprint,
  saveAddon,
  saveService,
  setServiceActive,
  sharedId,
} from './catalogue.ts';
import { asRole, useSuite } from './helpers.ts';
import { startingListProblem, startingListText } from './starting-list-file.ts';

const suite = useSuite();

// Section 4 of docs/requirements/catalogue.md, typed again here rather than read from the file.
const massage = (
  name: string,
  slug: string,
  pesos: number,
  minutes: number,
  includes: string[],
  vip: boolean,
  description: string,
) => ({
  name,
  slug,
  category: 'massage' as Category,
  description,
  priceCentavos: pesos * 100,
  priceIsFrom: false,
  durationMinutes: minutes,
  earnsCommission: true,
  includesVipRoom: vip,
  isActive: true,
  includes: [...includes].sort(),
});
const nails = (
  name: string,
  slug: string,
  pesos: number,
  minutes: number | null = null,
  priceIsFrom = false,
) => ({
  name,
  slug,
  category: 'nails' as Category,
  description: null,
  priceCentavos: pesos * 100,
  priceIsFrom,
  durationMinutes: minutes,
  earnsCommission: false,
  includesVipRoom: false,
  isActive: false,
  includes: [] as string[],
});
const three = ['ventosa', 'hot-compress', 'hot-stone'];

const SERVICES = [
  massage('GAIA TOUCH', 'gaia-touch', 499, 60, [], false,
    'Signature Full Body Massage with Swedish, Shiatsu, and Traditional Hilot techniques.'),
  massage('TETHYS FLOW', 'tethys-flow', 649, 60, ['ventosa', 'hot-compress'], false,
    'Signature Full Body Massage with Ventosa and Hot Compress.'),
  massage('HESTIA WARMTH', 'hestia-warmth', 749, 90, three, false,
    'Full Body Massage with Ventosa, Hot Stone and Hot Compress for deeper body relief.'),
  massage('AURORA BREEZE', 'aurora-breeze', 849, 120, three, true,
    'Extended Full Body Massage package with add-ons and VIP Room access.'),
  massage('30-Minute Back Massage', 'back-massage', 299, 30, [], false,
    'A focused 30-minute massage for the back, shoulders and neck.'),
  nails('Foot spa', 'foot-spa', 399),
  nails('Manicure', 'manicure', 189),
  nails('Pedicure', 'pedicure', 189, 30),
  nails('Gel Polish Plain', 'gel-polish-plain', 499, null, true),
  nails('Soft Gel Extension Plain', 'soft-gel-extension-plain', 599),
  nails("Removal, other's art", 'removal-other-art', 200),
  nails('Removal, own art', 'removal-own-art', 150),
];

const extra = (name: string, code: string, pesos: number, minutes: number | null) => ({
  name,
  code,
  category: (minutes === null ? 'nails' : 'massage') as Category,
  description: null,
  priceCentavos: pesos * 100,
  durationMinutes: minutes,
  isActive: minutes !== null,
});

const ADDONS = [
  extra('Ventosa', 'ventosa', 200, 0),
  extra('Hot Compress', 'hot-compress', 200, 0),
  extra('Hot Stone', 'hot-stone', 200, 0),
  extra('30-Minute Back Massage', 'back-massage-30', 299, 30),
  extra('VIP Room', 'vip-room', 200, 0),
  extra("Removal, other's art", 'removal-other-art-addon', 200, null),
  extra('Removal, own art', 'removal-own-art-addon', 150, null),
];

async function catalogue(): Promise<Catalogue> {
  const { rows } = await suite.db.query('select app.get_admin_catalogue() as all');
  return rows[0].all as Catalogue;
}

const withoutIds = <T extends { id: number; version: number }>(item: T) =>
  Object.fromEntries(
    Object.entries(item).filter(([key]) => key !== 'id' && key !== 'version'),
  ) as Omit<T, 'id' | 'version'>;

/** Without ids and versions, with included add-ons by code, in a fixed order. */
function listed({ services, addons }: Catalogue) {
  const code = new Map(addons.map((a) => [a.id, a.code]));
  const by = <T>(key: (item: T) => string) => (x: T, y: T) => key(x).localeCompare(key(y));
  return {
    services: services
      .map(({ includedAddonIds, ...item }) => ({
        ...withoutIds(item),
        includes: includedAddonIds.map((id) => code.get(id)!).sort(),
      }))
      .sort(by((s) => s.slug)),
    addons: addons.map(withoutIds).sort(by((a) => a.code)),
  };
}

test('adds exactly the list, and a second run changes nothing', async () => {
  // Before anything is deleted.
  const text = startingListText();
  expect(startingListProblem(text)).toBeNull();
  const owner = await sharedId(suite.db, 'owner');
  const before = await fingerprint(suite.db);

  await asRole(suite.db, 'postgres', owner, async () => {
    // Fails outside a transaction, so the deletes below can never run on their own.
    await suite.db.query('savepoint casa_inside_a_transaction');
    await suite.db.query('delete from app.catalogue_changes');
    await suite.db.query('delete from app.service_included_addons');
    await suite.db.query('delete from app.services');
    await suite.db.query('delete from app.addons');

    await suite.db.query(text);
    const first = await catalogue();
    const sorted = {
      services: [...SERVICES].sort((a, b) => a.slug.localeCompare(b.slug)),
      addons: [...ADDONS].sort((a, b) => a.code.localeCompare(b.code)),
    };
    expect(listed(first)).toEqual(sorted);
    expect(first.services).toHaveLength(12);
    expect(first.addons).toHaveLength(7);

    // Edit, switch off, and remove an included add-on: none of it may come back (C-4).
    const service = (slug: string) => first.services.find((s) => s.slug === slug)!;
    await saveService(
      suite.db,
      changeService(service('tethys-flow'), {
        p_name: 'Renamed',
        p_price_centavos: 1,
        p_included_addon_ids: [],
      }),
    );
    await setServiceActive(suite.db, service('gaia-touch'), false);
    const stone = first.addons.find((a) => a.code === 'hot-stone')!;
    await saveAddon(suite.db, changeAddon(stone, { p_price_centavos: 2 }));
    const edited = await fingerprint(suite.db);

    await suite.db.query(text);
    expect(await fingerprint(suite.db)).toEqual(edited);
  });

  expect(await fingerprint(suite.db)).toEqual(before);
});
