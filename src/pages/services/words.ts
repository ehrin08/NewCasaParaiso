import type { Category } from '../../../shared/api.ts';
import type { Kind } from './list.ts';

export const CATEGORY_WORDS: Record<Category, string> = { massage: 'Massage', nails: 'Nails' };

export const WORDS = {
  service: {
    list: 'Services',
    path: '/admin/services',
    noun: 'service',
    Noun: 'Service',
    add: 'Add service',
    addTitle: 'Add a service',
  },
  addon: {
    list: 'Add-ons',
    path: '/admin/services/add-ons',
    noun: 'add-on',
    Noun: 'Add-on',
    add: 'Add add-on',
    addTitle: 'Add an add-on',
  },
} as const satisfies Record<Kind, object>;

export const editPath = (kind: Kind, key: string) => `${WORDS[kind].path}/edit/${key}`;

/** What one screen of this area hands to the next in the history entry. */
export interface Carried {
  /** The list's filters, as in its address. */
  list?: string;
  /** The item whose "Edit" takes focus on the list. */
  focusItem?: number;
  /** The edit form starts on the length. */
  focusLength?: boolean;
}
