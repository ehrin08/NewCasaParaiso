import { describe, expect, test } from 'vitest';
import type { CatalogueAddon, CatalogueService } from '../../../shared/api.ts';
import {
  asksAboutZero,
  blankValues,
  checkForm,
  includable,
  isChanged,
  refusalErrors,
  valuesOfAddon,
  valuesOfService,
} from '../../../src/pages/services/form.ts';

const service: CatalogueService = {
  id: 7,
  version: 2,
  slug: 'tethys-flow',
  name: 'TETHYS FLOW',
  category: 'massage',
  description: null,
  priceCentavos: 149950,
  priceIsFrom: false,
  durationMinutes: 60,
  earnsCommission: true,
  includesVipRoom: false,
  isActive: true,
  includedAddonIds: [5, 2],
};
const addon = (id: number, name: string, extra: Partial<CatalogueAddon> = {}): CatalogueAddon => ({
  id,
  version: 1,
  code: name.toLowerCase().replaceAll(' ', '-'),
  name,
  category: 'massage',
  description: null,
  priceCentavos: 20000,
  durationMinutes: 0,
  isActive: true,
  ...extra,
});
const addService = { kind: 'service', mode: 'add' } as const;
const editActive = { kind: 'service', mode: 'edit', active: true, version: 2 } as const;
const typed = { ...blankValues(), category: 'massage', name: ' New  one ', priceCentavos: '649.50' };

describe('what a form starts with', () => {
  test('a loaded price has two decimals and no commas', () => {
    expect(valuesOfService(service)).toEqual({
      category: 'massage',
      name: 'TETHYS FLOW',
      description: '',
      priceCentavos: '1499.50',
      priceIsFrom: '',
      durationMinutes: '60',
      includedAddonIds: '2,5',
      includesVipRoom: '',
    });
    expect(valuesOfAddon(addon(1, 'Ventosa', { durationMinutes: null })).durationMinutes).toBe('');
  });

  test('going back to the old value counts as unchanged', () => {
    const start = valuesOfService(service);
    expect(isChanged(start, { ...start })).toBe(false);
    expect(isChanged(start, { ...start, name: 'x' })).toBe(true);
  });
});

describe('C-15 to C-19 checking before a save', () => {
  test('sends cleaned values and whole centavos', () => {
    expect(checkForm(typed, addService)).toEqual({
      ok: true,
      body: {
        category: 'massage',
        name: 'New one',
        description: null,
        priceCentavos: 64950,
        priceIsFrom: false,
        durationMinutes: null,
        includesVipRoom: false,
        includedAddonIds: [],
      },
    });
  });

  test('marks every wrong field, in screen order, with the words of the spec', () => {
    const result = checkForm(
      { ...blankValues(), priceCentavos: '649,50', durationMinutes: '60.5' },
      addService,
    );
    expect(result).toEqual({
      ok: false,
      errors: {
        category: 'Choose a category.',
        name: 'Enter a name.',
        priceCentavos: 'Enter the price in pesos, such as 649 or 649.50.',
        durationMinutes: 'Enter whole minutes, such as 45.',
      },
    });
    expect(Object.keys(result.ok ? {} : result.errors)).toEqual([
      'category',
      'name',
      'priceCentavos',
      'durationMinutes',
    ]);
  });

  test('C-20 a switched-on item needs its length', () => {
    const values = { ...valuesOfService(service), durationMinutes: '' };
    expect(checkForm(values, editActive)).toEqual({
      ok: false,
      errors: { durationMinutes: 'Enter the length. A switched-on service needs one.' },
    });
    expect(checkForm(values, { ...editActive, active: false })).toMatchObject({ ok: true });
    const extra = { ...blankValues(), name: 'A', priceCentavos: '1' };
    expect(checkForm(extra, { kind: 'addon', mode: 'edit', active: true, version: 1 })).toEqual({
      ok: false,
      errors: { durationMinutes: 'Enter the extra minutes. Use 0 if it adds no time.' },
    });
  });

  test('an edit sends the version and no category', () => {
    const result = checkForm(valuesOfService(service), editActive);
    expect(result.ok && result.body).toMatchObject({ version: 2, includedAddonIds: [2, 5] });
    expect(result.ok && result.body).not.toHaveProperty('category');
  });

  test('C-37 a new or changed price of zero asks first', () => {
    const values = { ...typed, priceCentavos: '0' };
    expect(asksAboutZero(values, blankValues())).toBe(true);
    expect(asksAboutZero(values, values)).toBe(false);
    expect(asksAboutZero(typed, blankValues())).toBe(false);
  });
});

describe('C-24 which add-ons can be ticked', () => {
  const addons = [
    addon(1, 'Ventosa'),
    addon(2, 'Hot Stone', { isActive: false }),
    addon(3, 'VIP Room'),
    addon(4, 'Back', { durationMinutes: 30 }),
    addon(5, 'Gel', { category: 'nails' }),
    addon(6, 'Old', { isActive: false }),
  ];

  test('massage add-ons that are on and add no time, A to Z, plus those already included', () => {
    expect(includable(addons, [2]).map((one) => one.label)).toEqual([
      'Hot Stone (switched off)',
      'Ventosa (\u20B1200.00)',
    ]);
  });
});

describe('C-33 refusals from the server', () => {
  test('land on their field', () => {
    const r = { reference: 'X' };
    expect(refusalErrors({ kind: 'name_taken', ...r }, 'service')).toEqual({
      name: 'Another service already has this name.',
    });
    expect(refusalErrors({ kind: 'name_taken', ...r }, 'addon')).toEqual({
      name: 'Another add-on already has this name.',
    });
    expect(refusalErrors({ kind: 'length_missing', ...r }, 'addon')).toEqual({
      durationMinutes: 'Enter the extra minutes. Use 0 if it adds no time.',
    });
    expect(refusalErrors({ kind: 'addon_in_use', names: ['A', 'B'], ...r }, 'addon')).toEqual({
      durationMinutes: 'Keep this at 0. It is included in: A, B.',
    });
    expect(refusalErrors({ kind: 'addon_unavailable', names: ['Ventosa'], ...r }, 'service')).toEqual({
      includedAddonIds: 'Ventosa can no longer be included. Untick it and save again.',
    });
    expect(refusalErrors({ kind: 'invalid', fields: { name: 'No.' }, ...r }, 'service')).toEqual({
      name: 'No.',
    });
  });
});
