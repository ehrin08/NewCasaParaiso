import { describe, expect, test } from 'vitest';
import {
  countLine,
  includesNames,
  isFiltered,
  lengthText,
  NO_FILTERS,
  pageOf,
  priceText,
  readFilters,
  writeFilters,
} from '../../../src/pages/services/list.ts';

const item = (name: string, isActive = true, category: 'massage' | 'nails' = 'massage') => ({
  name,
  isActive,
  category,
});
const names = (rows: { name: string }[]) => rows.map((row) => row.name);

describe('C-31 filters in the address', () => {
  test('are read, and values that are not valid are ignored', () => {
    expect(readFilters(new URLSearchParams('search=ga&status=off&category=nails&page=2'))).toEqual({
      search: 'ga',
      status: 'off',
      category: 'nails',
      page: 2,
    });
    expect(readFilters(new URLSearchParams('status=maybe&category=hair&page=0'))).toEqual(
      NO_FILTERS,
    );
    expect(readFilters(new URLSearchParams('page=1.5'))).toEqual(NO_FILTERS);
  });

  test('defaults are left out of the address', () => {
    expect(writeFilters(NO_FILTERS)).toBe('');
    expect(writeFilters({ search: ' Ga & b ', status: 'on', category: 'all', page: 1 })).toBe(
      '?search=Ga+%26+b&status=on',
    );
    expect(writeFilters({ ...NO_FILTERS, page: 3 })).toBe('?page=3');
  });

  test('"Clear filters" is for search, status and category only', () => {
    expect(isFiltered(NO_FILTERS)).toBe(false);
    expect(isFiltered({ ...NO_FILTERS, page: 2 })).toBe(false);
    expect(isFiltered({ ...NO_FILTERS, search: '  ' })).toBe(false);
    expect(isFiltered({ ...NO_FILTERS, category: 'nails' })).toBe(true);
  });
});

describe('C-31 one page of the list', () => {
  const items = [item('beta', false), item('Alpha', true, 'nails'), item('Gamma')];

  test('is sorted by name, ignoring capitals', () => {
    expect(names(pageOf(items, NO_FILTERS).rows)).toEqual(['Alpha', 'beta', 'Gamma']);
  });

  test('the filters work together, and search ignores capitals and end spaces', () => {
    const found = pageOf(items, { ...NO_FILTERS, search: ' MM ', status: 'on', category: 'massage' });
    expect(names(found.rows)).toEqual(['Gamma']);
    expect(pageOf(items, { ...NO_FILTERS, search: 'a', status: 'off' }).total).toBe(1);
  });

  test('16 items give a second page, and a page beyond the last shows the last', () => {
    const many = Array.from({ length: 16 }, (_, n) => item(`Item ${String(n).padStart(2, '0')}`));
    const first = pageOf(many, NO_FILTERS);
    expect(first).toMatchObject({ from: 1, to: 15, total: 16, page: 1, pages: 2 });
    const far = pageOf(many, { ...NO_FILTERS, page: 9 });
    expect(far).toMatchObject({ from: 16, to: 16, page: 2 });
    expect(names(far.rows)).toEqual(['Item 15']);
  });

  test('the count line', () => {
    expect(countLine({ from: 1, to: 12, total: 12 }, 'service')).toBe(
      'Showing 1 to 12 of 12 services',
    );
    expect(countLine({ from: 1, to: 1, total: 1 }, 'service')).toBe('Showing 1 to 1 of 1 service');
    expect(countLine({ from: 1, to: 2, total: 2 }, 'add-on')).toBe('Showing 1 to 2 of 2 add-ons');
  });
});

describe('C-30 what a row shows', () => {
  test('length and extra time', () => {
    expect(lengthText(60, 'service')).toBe('60 minutes');
    expect(lengthText(null, 'service')).toBe('Not set');
    expect(lengthText(null, 'addon')).toBe('Not set');
    expect(lengthText(0, 'addon')).toBe('No extra time');
    expect(lengthText(1, 'addon')).toBe('1 minute');
  });

  test('price', () => {
    expect(priceText(149900)).toBe('\u20B11,499.00');
    expect(priceText(49900, true)).toBe('From \u20B1499.00');
  });

  test('included add-ons by name, A to Z', () => {
    const addons = [
      { id: 1, name: 'ventosa' },
      { id: 2, name: 'Hot Stone' },
      { id: 3, name: 'Other' },
    ];
    expect(includesNames([1, 2], addons)).toBe('Hot Stone, ventosa');
    expect(includesNames([], addons)).toBe('');
  });
});
