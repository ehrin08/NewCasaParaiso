// The values of the service and add-on forms: what they start with, what is sent, and where
// a refusal is shown (catalogue screen spec, section 4). The field rules and their words are
// in shared/catalogue.ts.

import type {
  AddonChange,
  CatalogueAddon,
  CatalogueField,
  CatalogueService,
  NewAddon,
  NewService,
  ServiceChange,
} from '../../../shared/api.ts';
import {
  checkAddonChange,
  checkNewAddon,
  checkNewService,
  checkServiceChange,
  formatPesos,
  parseMinutes,
  parsePesos,
} from '../../../shared/catalogue.ts';
import type { SaveRefusal } from '../../auth/api.ts';
import { byName, type Kind } from './list.ts';

/**
 * As the form holds them, all text: a ticked box is "on", and the included add-ons are
 * their ids, smallest first, with commas between.
 */
export type FormValues = Record<CatalogueField, string>;
export type FieldMessages = Partial<Record<CatalogueField, string>>;

/** The fields in screen order, which decides where focus goes. */
export const blankValues = (): FormValues => ({
  category: '',
  name: '',
  description: '',
  priceCentavos: '',
  priceIsFrom: '',
  durationMinutes: '',
  includedAddonIds: '',
  includesVipRoom: '',
});

export const readIds = (text: string) => (text ? text.split(',').map(Number) : []);
export const writeIds = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',');

/** A loaded price, without the peso sign and without commas. */
const priceInput = (centavos: number) => formatPesos(centavos).slice(1).replaceAll(',', '');

function shared(item: CatalogueService | CatalogueAddon): FormValues {
  return {
    ...blankValues(),
    category: item.category,
    name: item.name,
    description: item.description ?? '',
    priceCentavos: priceInput(item.priceCentavos),
    durationMinutes: item.durationMinutes === null ? '' : String(item.durationMinutes),
  };
}

export const valuesOfAddon = (addon: CatalogueAddon) => shared(addon);

export const valuesOfService = (service: CatalogueService): FormValues => ({
  ...shared(service),
  priceIsFrom: service.priceIsFrom ? 'on' : '',
  includedAddonIds: writeIds(service.includedAddonIds),
  includesVipRoom: service.includesVipRoom ? 'on' : '',
});

export const isChanged = (values: FormValues, start: FormValues) =>
  (Object.keys(start) as CatalogueField[]).some((field) => values[field] !== start[field]);

export type FormMode =
  | { kind: Kind; mode: 'add' }
  | { kind: Kind; mode: 'edit'; active: boolean; version: number };

export type FormBody = NewService | ServiceChange | NewAddon | AddonChange;

const LENGTH_NEEDED: Record<Kind, string> = {
  service: 'Enter the length. A switched-on service needs one.',
  addon: 'Enter the extra minutes. Use 0 if it adds no time.',
};

export function checkForm(
  values: FormValues,
  form: FormMode,
): { ok: true; body: FormBody } | { ok: false; errors: FieldMessages } {
  const service = form.kind === 'service';
  const price = parsePesos(values.priceCentavos);
  const minutes = parseMinutes(values.durationMinutes, service ? 'length' : 'extra');
  const input = {
    category: values.category,
    name: values.name,
    description: values.description,
    priceCentavos: price.ok ? price.centavos : undefined,
    priceIsFrom: values.priceIsFrom === 'on',
    durationMinutes: minutes.ok ? minutes.minutes : null,
    includesVipRoom: values.includesVipRoom === 'on',
    includedAddonIds: readIds(values.includedAddonIds),
    version: form.mode === 'edit' ? form.version : undefined,
  };
  const check =
    form.mode === 'add'
      ? (service ? checkNewService : checkNewAddon)(input)
      : (service ? checkServiceChange : checkAddonChange)(input);

  const found: FieldMessages = check.ok ? {} : { ...check.fields };
  // What was typed says more than the missing number does.
  if (!price.ok) found.priceCentavos = price.message;
  if (!minutes.ok) found.durationMinutes = minutes.message;
  else if (minutes.minutes === null && form.mode === 'edit' && form.active) {
    found.durationMinutes = LENGTH_NEEDED[form.kind];
  }

  if (check.ok && Object.keys(found).length === 0) return { ok: true, body: check.value };
  const errors: FieldMessages = {};
  for (const field of Object.keys(blankValues()) as CatalogueField[]) {
    if (found[field]) errors[field] = found[field];
  }
  return { ok: false, errors };
}

/** A new or changed price of zero is asked about before it is saved (C-37). */
export function asksAboutZero(values: FormValues, start: FormValues) {
  const zero = (text: string) => {
    const price = parsePesos(text);
    return price.ok && price.centavos === 0;
  };
  return zero(values.priceCentavos) && !zero(start.priceCentavos);
}

/** The add-ons a massage service can tick, and those it already has (C-24). */
export function includable(addons: CatalogueAddon[], included: number[]) {
  return addons
    .filter(
      (addon) =>
        included.includes(addon.id) ||
        (addon.category === 'massage' &&
          addon.isActive &&
          addon.durationMinutes === 0 &&
          addon.code !== 'vip-room'),
    )
    .sort(byName)
    .map((addon) => ({
      id: addon.id,
      label: `${addon.name} (${addon.isActive ? formatPesos(addon.priceCentavos) : 'switched off'})`,
    }));
}

/** The field a refused save belongs to, with the words of section 4.4. */
export function refusalErrors(refusal: SaveRefusal, kind: Kind): FieldMessages {
  switch (refusal.kind) {
    case 'invalid':
      return refusal.fields;
    case 'name_taken':
      return { name: `Another ${kind === 'service' ? 'service' : 'add-on'} already has this name.` };
    case 'length_missing':
      return { durationMinutes: LENGTH_NEEDED[kind] };
    case 'addon_in_use':
      return { durationMinutes: `Keep this at 0. It is included in: ${refusal.names.join(', ')}.` };
    case 'addon_unavailable':
      return {
        includedAddonIds: `${refusal.names.join(', ') || 'An add-on'} can no longer be included. Untick it and save again.`,
      };
    case 'stale':
      return {};
  }
}
