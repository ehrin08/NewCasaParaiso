// What the two lists show: filters kept in the address, order, pages and the words in a row
// (catalogue screen spec, section 3).

import type { CatalogueAddon, Category } from '../../../shared/api.ts';
import { formatPesos } from '../../../shared/catalogue.ts';

export type Kind = 'service' | 'addon';

export interface Filters {
  search: string;
  status: 'all' | 'on' | 'off';
  category: 'all' | Category;
  page: number;
}

export const PAGE_SIZE = 15;
export const NO_FILTERS: Filters = { search: '', status: 'all', category: 'all', page: 1 };

/** Values in the address that are not valid are ignored. */
export function readFilters(params: URLSearchParams): Filters {
  const status = params.get('status');
  const category = params.get('category');
  const page = Number(params.get('page'));
  return {
    search: params.get('search') ?? '',
    status: status === 'on' || status === 'off' ? status : 'all',
    category: category === 'massage' || category === 'nails' ? category : 'all',
    page: Number.isSafeInteger(page) && page > 1 ? page : 1,
  };
}

/** The part of the address after the path. Defaults are left out. */
export function writeFilters({ search, status, category, page }: Filters): string {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (status !== 'all') params.set('status', status);
  if (category !== 'all') params.set('category', category);
  if (page > 1) params.set('page', String(page));
  const text = params.toString();
  return text && `?${text}`;
}

export const isFiltered = ({ search, status, category }: Filters) =>
  search.trim() !== '' || status !== 'all' || category !== 'all';

export const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });

const folded = (text: string) => text.normalize('NFC').toLowerCase();

export function pageOf<Item extends { name: string; isActive: boolean; category: Category }>(
  items: Item[],
  filters: Filters,
) {
  const sought = folded(filters.search.trim());
  const found = items
    .filter(
      (item) =>
        folded(item.name).includes(sought) &&
        (filters.status === 'all' || item.isActive === (filters.status === 'on')) &&
        (filters.category === 'all' || item.category === filters.category),
    )
    .sort(byName);
  const total = found.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const first = (page - 1) * PAGE_SIZE;
  const rows = found.slice(first, first + PAGE_SIZE);
  return { rows, total, page, pages, from: total ? first + 1 : 0, to: first + rows.length };
}

export function countLine(
  { from, to, total }: { from: number; to: number; total: number },
  noun: 'service' | 'add-on',
) {
  return `Showing ${from} to ${to} of ${total} ${noun}${total === 1 ? '' : 's'}`;
}

export function lengthText(minutes: number | null, kind: Kind) {
  if (minutes === null) return 'Not set';
  if (kind === 'addon' && minutes === 0) return 'No extra time';
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

export const priceText = (centavos: number, isFrom = false) =>
  `${isFrom ? 'From ' : ''}${formatPesos(centavos)}`;

/** The names of the included add-ons, A to Z. Empty when there are none. */
export function includesNames(ids: number[], addons: Pick<CatalogueAddon, 'id' | 'name'>[]) {
  return addons
    .filter((addon) => ids.includes(addon.id))
    .sort(byName)
    .map((addon) => addon.name)
    .join(', ');
}
