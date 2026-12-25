// Price history (design 0004, section 5): one row for every add, save and switch.
import { beforeAll, describe, expect, test } from 'vitest';
import type { CatalogueService } from '../../shared/api.ts';
import {
  asAdmin,
  changeAddon,
  changeService,
  newAddon,
  newService,
  saveAddon,
  saved,
  saveService,
  setAddonActive,
  setServiceActive,
  sharedId,
} from './catalogue.ts';
import { sharedSession, useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
beforeAll(async () => {
  admin = await sharedId(suite.db, 'admin');
});

async function history(column: 'service_id' | 'addon_id', id: number) {
  const { rows } = await suite.db.query(
    `select version, price::text as price, price_is_from, duration_minutes, is_active, changed_by
     from app.catalogue_changes where ${column} = $1 order by version`,
    [id],
  );
  return rows;
}

describe('one row for each change, with the version and the person', () => {
  test('a service', async () => {
    await asAdmin(suite.db, admin, async () => {
      let item = await saveService(suite.db, newService(suite.itemName('History')));
      item = await saveService(suite.db, changeService(item, { p_price_centavos: 70000 }));
      item = await setServiceActive(suite.db, item, true);
      item = await setServiceActive(suite.db, item, false);
      const row = (version: number, price: string, active: boolean) => ({
        version,
        price,
        price_is_from: false,
        duration_minutes: 60,
        is_active: active,
        changed_by: admin,
      });
      expect(await history('service_id', item.id)).toEqual([
        row(1, '649.50', false),
        row(2, '700.00', false),
        row(3, '700.00', true),
        row(4, '700.00', false),
      ]);
    });
  });

  test('an add-on', async () => {
    await asAdmin(suite.db, admin, async () => {
      let item = await saveAddon(suite.db, newAddon(suite.itemName('History')));
      item = await saveAddon(suite.db, changeAddon(item, { p_price_centavos: 25000 }));
      item = await setAddonActive(suite.db, item, true);
      expect(await history('addon_id', item.id)).toMatchObject([
        { version: 1, price: '200.00', price_is_from: null, is_active: false, changed_by: admin },
        { version: 2, price: '250.00', price_is_from: null, is_active: false, changed_by: admin },
        { version: 3, price: '250.00', price_is_from: null, is_active: true, changed_by: admin },
      ]);
    });
  });

  test('the owner login, as in a migration, is recorded without a person', async () => {
    await asAdmin(suite.db, admin, async () => {
      // Without claims, which is how a migration runs.
      await suite.db.query("select set_config('request.jwt.claims', '', true)");
      const { rows } = await suite.db.query(
        `insert into app.addons (code, name, category, price)
         values ('t-history-probe', $1, 'massage', 1) returning id`,
        [suite.itemName('Probe')],
      );
      expect(await history('addon_id', rows[0].id)).toMatchObject([
        { version: 1, changed_by: null },
      ]);
    });
  });
});

test('a save through the data API records who made it', async () => {
  const { token } = await sharedSession('admin');
  const item = await saved<CatalogueService>(
    'save_service',
    token,
    newService(suite.itemName('Real')),
  );
  expect(await history('service_id', item.id)).toMatchObject([{ version: 1, changed_by: admin }]);
});
