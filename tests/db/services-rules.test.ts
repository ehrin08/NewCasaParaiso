// What the save functions and the constraints hold (design 0004, sections 1 to 3; C-15 to
// C-27, C-36). Everything here is inside a transaction that is rolled back.
import { beforeAll, describe, expect, test } from 'vitest';
import { cleanDescription, cleanName } from '../../shared/catalogue.ts';
import type { Catalogue, CatalogueAddon, CatalogueService } from '../../shared/api.ts';
import {
  asAdmin,
  attempt,
  changeAddon,
  changeService,
  includable,
  newAddon,
  newService,
  saveAddon,
  saveAddonSql,
  saveService,
  saveServiceSql,
  setAddonActive,
  setServiceActive,
  sharedId,
  type AddonArgs,
  type ServiceArgs,
} from './catalogue.ts';
import { useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
beforeAll(async () => {
  admin = await sharedId(suite.db, 'admin');
});

const rolledBack = (work: () => Promise<void>) => asAdmin(suite.db, admin, work);
const name = (label = 'Item') => suite.itemName(label);
const service = (over: Partial<ServiceArgs> = {}) =>
  attempt(suite.db, ...saveServiceSql(newService(name(), over)));
const addon = (over: Partial<AddonArgs> = {}) =>
  attempt(suite.db, ...saveAddonSql(newAddon(name(), over)));
const sql = (text: string, values: unknown[] = []) => attempt(suite.db, text, values);

const CHECK = { code: '23514' };
const NOT_NULL = { code: '23502' };
const TOO_LONG = { code: '22001' };
const FOREIGN_KEY = { code: '23503' };
const UNIQUE = { code: '23505' };
const BROKEN_CALL = { code: '22023' };
const refused = (detail: string, names?: string[]) => ({
  code: detail === 'not_found' ? 'PT404' : 'PT409',
  detail,
  ...(names ? { names } : {}),
});

/** No row anywhere breaks R18 or R20. */
async function brokenRows() {
  const { rows } = await suite.db.query(
    `select l.service_id, l.addon_id
     from app.service_included_addons l
     join app.services s on s.id = l.service_id
     join app.addons a on a.id = l.addon_id
     where a.code = 'vip-room' or a.duration_minutes is distinct from 0
        or (s.is_active and not a.is_active)`,
  );
  return rows;
}

test('no item breaks the package or VIP Room rules (R18, R20)', async () => {
  expect(await brokenRows()).toEqual([]);
});

describe('limits (C-15 to C-19)', () => {
  test('name, description and price', async () => {
    await rolledBack(async () => {
      for (const make of [service, addon]) {
        expect(await make({ p_name: null })).toEqual(NOT_NULL);
        expect(await make({ p_name: '' })).toEqual(CHECK);
        expect(await make({ p_name: '     ' })).toEqual(CHECK);
        expect(await make({ p_name: 'a'.repeat(256) })).toEqual(TOO_LONG);
        expect(await make({ p_name: 'a'.repeat(255) })).toBe('allowed');
        expect(await make({ p_description: 'd'.repeat(2001) })).toEqual(CHECK);
        expect(await make({ p_description: 'd'.repeat(2000) })).toBe('allowed');
        expect(await make({ p_price_centavos: null })).toEqual(NOT_NULL);
        expect(await make({ p_price_centavos: -1 })).toEqual(CHECK);
        expect(await make({ p_price_centavos: '10000000000' })).toEqual({ code: '22003' });
        expect(await make({ p_price_centavos: '9999999999' })).toBe('allowed');
        expect(await make({ p_price_centavos: 0 })).toBe('allowed');
        expect(await make({ p_category: 'hair' })).toEqual(CHECK);
      }
    });
  });

  test('money comes back to the centavo, and plain spaces are trimmed', async () => {
    await rolledBack(async () => {
      const label = name('Trimmed');
      const made = await saveService(suite.db, newService(`  ${label}  `));
      expect(made).toMatchObject({ name: label, priceCentavos: 64950 });
      const extra = await saveAddon(suite.db, newAddon(name(), { p_price_centavos: 1 }));
      expect(extra.priceCentavos).toBe(1);
    });
  });

  test('minutes', async () => {
    await rolledBack(async () => {
      for (const minutes of [14, 481]) {
        expect(await service({ p_duration_minutes: minutes })).toEqual(CHECK);
      }
      for (const minutes of [15, 480, null]) {
        expect(await service({ p_duration_minutes: minutes })).toBe('allowed');
      }
      for (const minutes of [-1, 481]) {
        expect(await addon({ p_duration_minutes: minutes })).toEqual(CHECK);
      }
      for (const minutes of [0, 480, null]) {
        expect(await addon({ p_duration_minutes: minutes })).toBe('allowed');
      }
    });
  });

  test('a missing yes or no is refused', async () => {
    await rolledBack(async () => {
      expect(await service({ p_price_is_from: null })).toEqual(NOT_NULL);
      expect(await service({ p_includes_vip_room: null })).toEqual(NOT_NULL);
    });
  });
});

const FORBIDDEN = [
  0x01, 0x09, 0x1f, 0x7f, 0x85, 0x9f, 0xad, 0x61c, 0x200b, 0x200e, 0x200f, 0x2028, 0x202e, 0x2060,
  0x206f, 0xfeff,
];
const hex = (code: number) => `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;

describe('characters in names and descriptions', () => {
  test.each([...FORBIDDEN, 0x0a])('%i is refused in a name', async (code) => {
    await rolledBack(async () => {
      const text = `a${String.fromCodePoint(code)}b`;
      expect(await service({ p_name: `${name()} ${text}` }), hex(code)).toEqual(CHECK);
      expect(await addon({ p_name: `${name()} ${text}` }), hex(code)).toEqual(CHECK);
    });
  });

  test.each(FORBIDDEN)('%i is refused in a description', async (code) => {
    await rolledBack(async () => {
      const text = `a${String.fromCodePoint(code)}b`;
      expect(await service({ p_description: text }), hex(code)).toEqual(CHECK);
      expect(await addon({ p_description: text }), hex(code)).toEqual(CHECK);
    });
  });

  test('line breaks in a description, joiners, and other scripts are accepted', async () => {
    await rolledBack(async () => {
      expect(await service({ p_description: 'one\ntwo' })).toBe('allowed');
      // The joiners some scripts and emoji need, and ordinary non-ASCII letters.
      expect(await service({ p_name: `${name()} Ba\u00F1os \u200C\u200D \u6309\u6469` })).toBe(
        'allowed',
      );
    });
  });

  test('a name of only a no-break space is refused', async () => {
    await rolledBack(async () => {
      expect(await service({ p_name: '\u00A0' })).toEqual(CHECK);
    });
  });

  test('whatever shared/catalogue.ts cleans, the constraints accept', async () => {
    await rolledBack(async () => {
      for (const code of [...FORBIDDEN, 0x0a, 0x0d, 0x2029, 0x3000, 0xa0, 0xd800]) {
        const dirty = `a${String.fromCharCode(code)}b`;
        const label = `${name()} ${dirty}`;
        const made = await service({
          p_name: cleanName(label),
          p_description: cleanDescription(dirty),
        });
        expect(made, hex(code)).toBe('allowed');
      }
    });
  });
});

describe('names and identifiers (R9 to R11; C-21 to C-23)', () => {
  test('one name for each kind, ignoring capitals', async () => {
    await rolledBack(async () => {
      const label = name('Same');
      await saveService(suite.db, newService(label));
      expect(await service({ p_name: label.toUpperCase() })).toEqual(refused('name_taken'));
      // A service and an add-on may share a name.
      await saveAddon(suite.db, newAddon(label));
      expect(await addon({ p_name: ` ${label.toUpperCase()} ` })).toEqual(refused('name_taken'));
      const other = await saveService(suite.db, newService(name('Other')));
      expect(
        await sql(...saveServiceSql(changeService(other, { p_name: label }))),
      ).toEqual(refused('name_taken'));
    });
  });

  test('made from the name, numbered when taken, and never changed', async () => {
    await rolledBack(async () => {
      const label = name('Ba\u00F1os -- Scrub!');
      const stem = label.replace(' Ba\u00F1os -- Scrub!', '-banos-scrub');
      const first = await saveService(suite.db, newService(label));
      expect(first.slug).toBe(stem);
      const second = await saveService(suite.db, newService(`${label}?`));
      expect(second.slug).toBe(`${stem}-2`);
      expect((await saveService(suite.db, newService(`${label}??`))).slug).toBe(`${stem}-3`);
      expect((await saveAddon(suite.db, newAddon(label))).code).toBe(stem);
      const renamed = await saveService(suite.db, changeService(first, { p_name: name() }));
      expect(renamed.slug).toBe(stem);
    });
  });

  test('a name with nothing usable, and a very long one', async () => {
    await rolledBack(async () => {
      const made = await saveService(suite.db, newService('\u6309\u6469'));
      expect(made.slug).toMatch(/^service(-\d+)?$/);
      expect((await saveAddon(suite.db, newAddon('\u6309\u6469'))).code).toMatch(/^addon(-\d+)?$/);
      const long = await saveService(suite.db, newService(`${name()} ${'x'.repeat(200)}`));
      expect(long.slug).toHaveLength(60);
    });
  });

  test('an edit never changes the category (R12)', async () => {
    await rolledBack(async () => {
      const made = await saveService(suite.db, newService(name()));
      const same = await saveService(suite.db, changeService(made, { p_category: 'nails' }));
      expect(same).toMatchObject({ category: 'massage', earnsCommission: true });
      const extra = await saveAddon(suite.db, newAddon(name()));
      expect(
        (await saveAddon(suite.db, changeAddon(extra, { p_category: 'nails' }))).category,
      ).toBe('massage');
    });
  });
});

describe('category, VIP Room, commission and "from" (C-26, C-27)', () => {
  test('commission follows the category, and new items start off', async () => {
    await rolledBack(async () => {
      expect(await saveService(suite.db, newService(name()))).toMatchObject({
        earnsCommission: true,
        isActive: false,
        version: 1,
      });
      const nails = await saveService(suite.db, newService(name(), { p_category: 'nails' }));
      expect(nails).toMatchObject({ earnsCommission: false, isActive: false });
      expect((await saveAddon(suite.db, newAddon(name()))).isActive).toBe(false);
      expect(
        await sql('update app.services set earns_commission = true where id = $1', [nails.id]),
      ).toEqual({ code: '428C9' });
    });
  });

  test('only massage includes the VIP Room, only nails are "from"', async () => {
    await rolledBack(async () => {
      expect(await service({ p_category: 'nails', p_includes_vip_room: true })).toEqual(CHECK);
      expect(await service({ p_includes_vip_room: true })).toBe('allowed');
      expect(await service({ p_price_is_from: true })).toEqual(CHECK);
      expect(await service({ p_category: 'nails', p_price_is_from: true })).toBe('allowed');
    });
  });
});

describe('versions (R28, C-28)', () => {
  test('every save and switch raises the version by 1, a change of add-ons too', async () => {
    await rolledBack(async () => {
      const extra = await includable(suite.db, name('Extra'));
      expect(extra.version).toBe(2);
      let made = await saveService(suite.db, newService(name()));
      made = await saveService(suite.db, changeService(made, { p_included_addon_ids: [extra.id] }));
      expect(made).toMatchObject({ version: 2, includedAddonIds: [extra.id] });
      made = await setServiceActive(suite.db, made, true);
      made = await setServiceActive(suite.db, made, true);
      made = await setServiceActive(suite.db, made, false);
      expect(made.version).toBe(5);
      // A later data fix in a migration counts too.
      await suite.db.query('update app.services set price = 1 where id = $1', [made.id]);
      expect(await sql(...saveServiceSql(changeService(made)))).toEqual(refused('stale'));
    });
  });

  test('old or missing data is refused first, before any other rule', async () => {
    await rolledBack(async () => {
      const made = await saveService(suite.db, newService(name()));
      const taken = await saveService(suite.db, newService(name('Taken')));
      const extra = await saveAddon(suite.db, newAddon(name()));
      for (const version of [made.version + 1, null]) {
        const bad = changeService(made, { p_name: taken.name, p_version: version });
        expect(await sql(...saveServiceSql(bad))).toEqual(refused('stale'));
        expect(await sql('select app.set_service_active($1, $2, true)', [made.id, version])).toEqual(
          refused('stale'),
        );
        expect(
          await sql(...saveAddonSql(changeAddon(extra, { p_version: version }))),
        ).toEqual(refused('stale'));
        expect(await sql('select app.set_addon_active($1, $2, true)', [extra.id, version])).toEqual(
          refused('stale'),
        );
      }
    });
  });

  test('an item that is not there', async () => {
    await rolledBack(async () => {
      for (const statement of [
        saveServiceSql(newService(name(), { p_id: -1, p_version: 1 })),
        saveAddonSql(newAddon(name(), { p_id: -1, p_version: 1 })),
        ['select app.set_service_active(-1, 1, true)', []],
        ['select app.set_addon_active(null, 1, true)', []],
      ] as [string, unknown[]][]) {
        expect(await sql(...statement), statement[0]).toEqual(refused('not_found'));
      }
    });
  });
});

describe('lengths (R8, C-20)', () => {
  test('without a length an item is saved off, and cannot be switched or left on', async () => {
    await rolledBack(async () => {
      const none = await saveService(suite.db, newService(name(), { p_duration_minutes: null }));
      expect(
        await sql('select app.set_service_active($1, $2, true)', [none.id, none.version]),
      ).toEqual(refused('length_missing'));
      const extra = await saveAddon(suite.db, newAddon(name(), { p_duration_minutes: null }));
      expect(
        await sql('select app.set_addon_active($1, $2, true)', [extra.id, extra.version]),
      ).toEqual(refused('length_missing'));

      const on = await setServiceActive(
        suite.db,
        await saveService(suite.db, newService(name())),
        true,
      );
      expect(
        await sql(...saveServiceSql(changeService(on, { p_duration_minutes: null }))),
      ).toEqual(refused('length_missing'));
      const extraOn = await includable(suite.db, name());
      expect(
        await sql(...saveAddonSql(changeAddon(extraOn, { p_duration_minutes: null }))),
      ).toEqual(refused('length_missing'));
    });
  });

  test('set_active with neither yes nor no changes nothing', async () => {
    await rolledBack(async () => {
      const made = await saveService(suite.db, newService(name()));
      expect(
        await sql('select app.set_service_active($1, $2, null)', [made.id, made.version]),
      ).toEqual(NOT_NULL);
    });
  });
});

describe('included add-ons (R16 to R18; C-24, C-25, C-36)', () => {
  const unavailable = (names: string[]) => refused('addon_unavailable', names);

  test('a broken list is never "no add-ons"', async () => {
    await rolledBack(async () => {
      const extra = await includable(suite.db, name());
      const lists: (number | null)[][] = [
        [extra.id, extra.id],
        [null],
        [extra.id, null],
        Array.from({ length: 51 }, (_, i) => -1 - i),
      ];
      expect(await service({ p_included_addon_ids: null })).toEqual(BROKEN_CALL);
      for (const list of lists) {
        expect(await service({ p_included_addon_ids: list })).toEqual(BROKEN_CALL);
      }
      // 50 is a list of add-ons that do not exist, not a broken call.
      const fifty = Array.from({ length: 50 }, (_, i) => -1 - i);
      expect(await service({ p_included_addon_ids: fifty })).toEqual(unavailable([]));
    });
  });

  test('unknown, nail, VIP Room, timed and switched-off add-ons are refused, by name', async () => {
    await rolledBack(async () => {
      const nail = await includable(suite.db, name('Nail'), 'nails');
      const off = await saveAddon(suite.db, newAddon(name('Off')));
      const timed = await setAddonActive(
        suite.db,
        await saveAddon(suite.db, newAddon(name('Timed'), { p_duration_minutes: 30 })),
        true,
      );
      // The real VIP Room add-on, made up only if casa-test has no starting list yet.
      let vip = (
        await suite.db.query("select id, name from app.addons where code = 'vip-room'")
      ).rows[0] as { id: string; name: string } | undefined;
      vip ??= (
        await suite.db.query(
          `insert into app.addons (code, name, category, price, duration_minutes, is_active)
           values ('vip-room', $1, 'massage', 200, 0, true) returning id, name`,
          [name('VIP')],
        )
      ).rows[0] as { id: string; name: string };

      expect(await service({ p_included_addon_ids: [-1] })).toEqual(unavailable([]));
      for (const refusedAddon of [nail, off, timed, { id: Number(vip.id), name: vip.name }]) {
        expect(await service({ p_included_addon_ids: [refusedAddon.id] })).toEqual(
          unavailable([refusedAddon.name]),
        );
      }
      // Nail services have no included add-ons.
      expect(await service({ p_category: 'nails', p_included_addon_ids: [nail.id] })).toEqual(
        unavailable([nail.name]),
      );
      expect(await brokenRows()).toEqual([]);
    });
  });

  test('a package holds its add-ons on and at 0 minutes', async () => {
    await rolledBack(async () => {
      const extra: CatalogueAddon = await includable(suite.db, name('Extra'));
      let pack: CatalogueService = await saveService(
        suite.db,
        newService(name('Pack'), { p_included_addon_ids: [extra.id] }),
      );
      const offOnly = await saveService(
        suite.db,
        newService(name('Another'), { p_included_addon_ids: [extra.id] }),
      );
      // The database sorts the names by its own rules, so their order is not compared.
      const both = {
        code: 'PT409',
        detail: 'addon_in_use',
        names: expect.arrayContaining([offOnly.name, pack.name]),
      };

      // Minutes: any package, switched off ones included.
      for (const minutes of [30, null]) {
        expect(
          await sql(...saveAddonSql(changeAddon(extra, { p_duration_minutes: minutes }))),
        ).toEqual(both);
      }
      pack = await setServiceActive(suite.db, pack, true);
      // Off: only switched-on packages stand in the way.
      expect(
        await sql('select app.set_addon_active($1, $2, false)', [extra.id, extra.version]),
      ).toEqual(refused('addon_in_use', [pack.name]));

      pack = await setServiceActive(suite.db, pack, false);
      const off = await setAddonActive(suite.db, extra, false);
      // Decision 1: a switched-off package keeps it and can still be saved.
      pack = await saveService(suite.db, changeService(pack, { p_price_centavos: 1 }));
      expect(pack.includedAddonIds).toEqual([extra.id]);
      expect(
        await sql('select app.set_service_active($1, $2, true)', [pack.id, pack.version]),
      ).toEqual(unavailable([off.name]));
      // Once removed it cannot be added again while off.
      pack = await saveService(suite.db, changeService(pack, { p_included_addon_ids: [] }));
      expect(pack.includedAddonIds).toEqual([]);
      expect(
        await sql(...saveServiceSql(changeService(pack, { p_included_addon_ids: [extra.id] }))),
      ).toEqual(unavailable([off.name]));
      expect(await brokenRows()).toEqual([]);
    });
  });

  test('the foreign keys hold even against the owner login', async () => {
    await rolledBack(async () => {
      const link = 'insert into app.service_included_addons (service_id, addon_id) values ($1, $2)';
      const massage = await saveService(suite.db, newService(name()));
      const nails = await saveService(suite.db, newService(name(), { p_category: 'nails' }));
      const extra = await includable(suite.db, name());
      const nail = await includable(suite.db, name(), 'nails');
      const timed = await saveAddon(suite.db, newAddon(name(), { p_duration_minutes: 30 }));
      expect(await sql(link, [nails.id, extra.id])).toEqual(FOREIGN_KEY);
      expect(await sql(link, [massage.id, nail.id])).toEqual(FOREIGN_KEY);
      expect(await sql(link, [massage.id, timed.id])).toEqual(FOREIGN_KEY);
      expect(await sql(link, [massage.id, extra.id])).toBe('allowed');
      expect(await sql(link, [massage.id, extra.id])).toEqual(UNIQUE);
      expect(
        await sql('update app.addons set duration_minutes = 15 where id = $1', [extra.id]),
      ).toEqual(FOREIGN_KEY);
      expect(
        await sql("update app.service_included_addons set category = 'nails', addon_minutes = 0"),
      ).toEqual(CHECK);
    });
  });
});

test('the admin reads everything, on and off, by name ignoring capitals', async () => {
  await rolledBack(async () => {
    const stem = name('order');
    const extra = await includable(suite.db, `${stem} extra`);
    const b = await saveService(suite.db, newService(`${stem} B`));
    const a = await saveService(
      suite.db,
      newService(`${stem} a`, { p_included_addon_ids: [extra.id], p_description: 'text' }),
    );
    const { rows } = await suite.db.query('select api.get_admin_catalogue() as all');
    const all = rows[0].all as Catalogue;
    expect(all.services.filter((s) => s.name.startsWith(stem))).toEqual([a, b]);
    expect(all.addons.find((x) => x.id === extra.id)).toEqual(extra);
    expect(a).toEqual({
      id: expect.any(Number),
      version: 1,
      slug: expect.any(String),
      name: `${stem} a`,
      category: 'massage',
      description: 'text',
      priceCentavos: 64950,
      priceIsFrom: false,
      durationMinutes: 60,
      earnsCommission: true,
      includesVipRoom: false,
      isActive: false,
      includedAddonIds: [extra.id],
    });
    expect(extra).toEqual({
      id: expect.any(Number),
      version: 2,
      code: expect.any(String),
      name: `${stem} extra`,
      category: 'massage',
      description: null,
      priceCentavos: 20000,
      durationMinutes: 0,
      isActive: true,
    });
  });
});
