// Catalogue field rules and money, used by the form and by the Worker: design 0004,
// sections 3, 8 and 9. The messages are those of the screen spec, section 4.4. The database
// holds the same limits as constraints, and is the real guard.
import type {
  AddonChange,
  AddonFields,
  CatalogueField,
  Category,
  NewAddon,
  NewService,
  ServiceChange,
  ServiceFields,
} from './api.ts';

export type Checked<T> =
  | { ok: true; value: T }
  | { ok: false; fields: Partial<Record<CatalogueField, string>> };

type Fields = Partial<Record<CatalogueField, string>>;
type Input = Record<string, unknown>;

const NAME_LIMIT = 255;
const DESCRIPTION_LIMIT = 2000;
const PRICE_LIMIT = 9_999_999_999; // centavos
const MINUTES_LIMIT = 480;
const SERVICE_MINUTES_MINIMUM = 15;
const INCLUDED_LIMIT = 50;
const VERSION_LIMIT = 2147483647;

const PRICE_MISSING = 'Enter a price.';
const PRICE_NOT_A_NUMBER = 'Enter the price in pesos, such as 649 or 649.50.';
const PRICE_NEGATIVE = 'The price cannot be below \u20B10.00.';
const PRICE_DECIMALS = 'Use no more than two decimal places.';
const PRICE_TOO_HIGH = 'Use \u20B199,999,999.99 or less.';
const MINUTES_EXAMPLE = {
  length: 'Enter whole minutes, such as 45.',
  extra: 'Enter whole minutes, such as 30.',
};
// For a value our own forms cannot send. The screen spec has no words for it.
const WRONG_VALUE = 'Check this field.';

// Invisible and text-direction characters. The control characters and the line and
// paragraph separators, which the constraints also refuse, are turned into spaces or line
// breaks before these are removed.
const INVISIBLE = /[\u00AD\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
// JavaScript counts the four Hangul fillers as letters, though they show nothing.
export const LETTER_OR_DIGIT = /(?![\u115F\u1160\u3164\uFFA0])[\p{L}\p{N}]/u;

/** Broken characters replaced, invisible ones removed, composed (NFC). */
function tidy(text: string): string {
  return text.replace(/\p{Surrogate}/gu, '\uFFFD').replace(INVISIBLE, '').normalize('NFC');
}

export function cleanName(text: string): string {
  return tidy(text)
    .replace(/[\p{Cc}\p{White_Space}]+/gu, ' ')
    .replace(/^ | $/g, '');
}

/** As a name, but line breaks stay. Empty is null. */
export function cleanDescription(text: string): string | null {
  const cleaned = tidy(text)
    .replace(/\r\n|[\r\u2028\u2029]/g, '\n')
    .replace(/(?:(?!\n)[\p{Cc}\p{White_Space}])+/gu, ' ')
    .trim();
  return cleaned === '' ? null : cleaned;
}

/** Characters as the database counts them. */
const length = (text: string) => [...text].length;

function checkName(value: unknown, fields: Fields): string {
  const name = typeof value === 'string' ? cleanName(value) : '';
  if (!LETTER_OR_DIGIT.test(name)) fields.name = 'Enter a name.';
  else if (length(name) > NAME_LIMIT) fields.name = 'Use 255 characters or fewer.';
  return name;
}

function checkDescription(value: unknown, fields: Fields): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') {
    fields.description = WRONG_VALUE;
    return null;
  }
  const description = cleanDescription(value);
  if (description !== null && length(description) > DESCRIPTION_LIMIT) {
    fields.description = 'Use 2,000 characters or fewer.';
  }
  return description;
}

function priceProblem(value: unknown): string | null {
  if (value === undefined || value === null) return PRICE_MISSING;
  if (typeof value !== 'number' || Number.isNaN(value)) return PRICE_NOT_A_NUMBER;
  if (value < 0) return PRICE_NEGATIVE;
  if (value > PRICE_LIMIT) return PRICE_TOO_HIGH;
  return Number.isInteger(value) ? null : PRICE_DECIMALS;
}

/** null is "not known yet", which only a switched-off item may have. The database says so. */
function checkMinutes(value: unknown, kind: 'length' | 'extra', fields: Fields): number | null {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    fields.durationMinutes = MINUTES_EXAMPLE[kind];
    return null;
  }
  const minimum = kind === 'length' ? SERVICE_MINUTES_MINIMUM : 0;
  if (value < minimum || value > MINUTES_LIMIT) {
    fields.durationMinutes = `Enter ${minimum} to ${MINUTES_LIMIT} minutes.`;
  }
  return value;
}

function checkSwitch(input: Input, key: 'priceIsFrom' | 'includesVipRoom', fields: Fields) {
  const value = input[key];
  if (typeof value !== 'boolean') fields[key] = WRONG_VALUE;
  return value === true;
}

function checkIncluded(value: unknown, fields: Fields): number[] {
  // Array.from, so that a hole in the list counts as an entry and is refused.
  const ids: unknown[] | null = Array.isArray(value) ? Array.from(value) : null;
  const valid =
    ids !== null &&
    ids.length <= INCLUDED_LIMIT &&
    ids.every((id) => Number.isSafeInteger(id) && (id as number) >= 1) &&
    new Set(ids).size === ids.length;
  if (!valid) {
    fields.includedAddonIds = 'Check the included add-ons.';
    return [];
  }
  return ids as number[];
}

function serviceFields(input: Input, fields: Fields): ServiceFields {
  const name = checkName(input.name, fields);
  const description = checkDescription(input.description, fields);
  const price = priceProblem(input.priceCentavos);
  if (price) fields.priceCentavos = price;
  return {
    name,
    description,
    priceCentavos: input.priceCentavos as number,
    priceIsFrom: checkSwitch(input, 'priceIsFrom', fields),
    durationMinutes: checkMinutes(input.durationMinutes, 'length', fields),
    includesVipRoom: checkSwitch(input, 'includesVipRoom', fields),
    includedAddonIds: checkIncluded(input.includedAddonIds, fields),
  };
}

function addonFields(input: Input, fields: Fields): AddonFields {
  const name = checkName(input.name, fields);
  const description = checkDescription(input.description, fields);
  const price = priceProblem(input.priceCentavos);
  if (price) fields.priceCentavos = price;
  return {
    name,
    description,
    priceCentavos: input.priceCentavos as number,
    durationMinutes: checkMinutes(input.durationMinutes, 'extra', fields),
  };
}

function checkCategory(value: unknown, fields: Fields): Category {
  if (value !== 'massage' && value !== 'nails') fields.category = 'Choose a category.';
  return value as Category;
}

function checked<T>(value: T, fields: Fields): Checked<T> {
  return Object.keys(fields).length === 0 ? { ok: true, value } : { ok: false, fields };
}

/** A version cannot be marked on a form, so a wrong one is refused with no field. */
function isVersion(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= VERSION_LIMIT;
}

export function checkNewService(input: Input): Checked<NewService> {
  const fields: Fields = {};
  const category = checkCategory(input.category, fields);
  const value = serviceFields(input, fields);
  if (category === 'nails') {
    if (value.includesVipRoom) {
      fields.includesVipRoom = 'Only massage services can include the VIP Room.';
    }
    if (value.includedAddonIds.length > 0) {
      fields.includedAddonIds = 'Nail services cannot include add-ons.';
    }
  }
  if (category === 'massage' && value.priceIsFrom) {
    fields.priceIsFrom = 'Only nail services can have a "from" price.';
  }
  return checked({ category, ...value }, fields);
}

export function checkServiceChange(input: Input): Checked<ServiceChange> {
  const fields: Fields = {};
  const value = serviceFields(input, fields);
  if (!isVersion(input.version)) return { ok: false, fields };
  return checked({ ...value, version: input.version }, fields);
}

export function checkNewAddon(input: Input): Checked<NewAddon> {
  const fields: Fields = {};
  const category = checkCategory(input.category, fields);
  return checked({ category, ...addonFields(input, fields) }, fields);
}

export function checkAddonChange(input: Input): Checked<AddonChange> {
  const fields: Fields = {};
  const value = addonFields(input, fields);
  if (!isVersion(input.version)) return { ok: false, fields };
  return checked({ ...value, version: input.version }, fields);
}

/** What was typed, as whole centavos. Works on the digits: no floating-point money. */
export function parsePesos(
  text: string,
): { ok: true; centavos: number } | { ok: false; message: string } {
  const typed = text.trim().replace(/^\u20B1/, '').trim();
  if (typed === '') return { ok: false, message: PRICE_MISSING };

  const match = /^(-?)(\d+|[1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d+))?$/.exec(typed);
  if (!match) return { ok: false, message: PRICE_NOT_A_NUMBER };
  const [, minus, whole, decimals = ''] = match;
  if (minus) return { ok: false, message: PRICE_NEGATIVE };
  if (decimals.length > 2) return { ok: false, message: PRICE_DECIMALS };

  // Both parts are whole numbers. One too long to be exact is still far over the limit.
  const centavos = Number(whole.replaceAll(',', '')) * 100 + Number(decimals.padEnd(2, '0'));
  if (centavos > PRICE_LIMIT) return { ok: false, message: PRICE_TOO_HIGH };
  return { ok: true, centavos };
}

/**
 * Digits only; empty is null. The range is checked with the other fields.
 * `kind` picks the example in the message: a service's length or an add-on's extra minutes.
 */
export function parseMinutes(
  text: string,
  kind: 'length' | 'extra' = 'length',
): { ok: true; minutes: number | null } | { ok: false; message: string } {
  const typed = text.trim();
  if (typed === '') return { ok: true, minutes: null };
  if (!/^\d+$/.test(typed)) return { ok: false, message: MINUTES_EXAMPLE[kind] };
  return { ok: true, minutes: Number(typed) };
}

/** The only place that writes "₱". */
export function formatPesos(centavos: number): string {
  const rest = centavos % 100;
  const pesos = String((centavos - rest) / 100).replace(/\B(?=(\d{3})+$)/g, ',');
  return `\u20B1${pesos}.${String(rest).padStart(2, '0')}`;
}
