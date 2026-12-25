import { describe, expect, test } from 'vitest';
import {
  checkAddonChange,
  checkNewAddon,
  checkNewService,
  checkServiceChange,
  cleanDescription,
  cleanName,
  formatPesos,
  parseMinutes,
  parsePesos,
} from '../../../shared/catalogue.ts';

const service = {
  category: 'massage',
  name: 'Made Up',
  description: null,
  priceCentavos: 64950,
  priceIsFrom: false,
  durationMinutes: 60,
  includesVipRoom: false,
  includedAddonIds: [1, 2],
};
const addon = {
  category: 'massage',
  name: 'Made Up',
  description: null,
  priceCentavos: 20000,
  durationMinutes: 0,
};

const MAX_PRICE = 9_999_999_999;

const serviceWith = (change: object) => checkNewService({ ...service, ...change });
const addonWith = (change: object) => checkNewAddon({ ...addon, ...change });

// Every character the database constraints refuse in a name (design 0004, section 1).
const FORBIDDEN =
  /[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/;

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
const EVERY_FORBIDDEN = [
  ...range(0x0000, 0x001f),
  ...range(0x007f, 0x009f),
  '\u00AD',
  '\u061C',
  '\u200B',
  '\u200E',
  '\u200F',
  ...range(0x2028, 0x202e),
  ...range(0x2060, 0x206f),
  '\uFEFF',
];

describe('cleanName', () => {
  test.each([
    ['ends', '  Gaia  ', 'Gaia'],
    ['runs of white space', 'Gaia \t\n  Touch', 'Gaia Touch'],
    ['no-break and ideographic spaces', '\u00A0Gaia\u00A0\u3000Touch\u00A0', 'Gaia Touch'],
    ['line and paragraph separators', 'Gaia\u2028Touch\u2029Spa', 'Gaia Touch Spa'],
    ['control characters', 'Gaia\u0000Touch\u0085Spa', 'Gaia Touch Spa'],
    ['copied invisible characters', '\uFEFF\u200EGaia\u200B Touch\u202E', 'Gaia Touch'],
    ['an invisible character between spaces', 'Gaia \u200B Touch', 'Gaia Touch'],
    ['composed to NFC', 'Ban\u0303os', 'Ba\u00F1os'],
    ['composed after removal', 'Ban\u200B\u0303os', 'Ba\u00F1os'],
    ['joiners stay', 'a\u200Cb\u200Dc', 'a\u200Cb\u200Dc'],
    ['broken characters replaced', 'a\uD800b\uDC00', 'a\uFFFDb\uFFFD'],
    ['pairs stay', 'Spa \u{1F33F}', 'Spa \u{1F33F}'],
  ])('%s', (_what, input, expected) => {
    expect(cleanName(input)).toBe(expected);
  });

  test('never leaves a character the database refuses', () => {
    for (const character of EVERY_FORBIDDEN) {
      const cleaned = cleanName(`a${character}b`);
      expect(FORBIDDEN.test(cleaned), character.codePointAt(0)!.toString(16)).toBe(false);
      expect(cleanName(cleaned)).toBe(cleaned);
    }
  });
});

describe('cleanDescription', () => {
  test.each<[string, string, string | null]>([
    ['line breaks stay', 'One\nTwo\n\nThree', 'One\nTwo\n\nThree'],
    ['every kind of line break', 'a\r\nb\rc\u2028d\u2029e', 'a\nb\nc\nd\ne'],
    ['other controls and runs', 'a\t\t b\u000Bc', 'a b c'],
    ['ends', ' \n One \n ', 'One'],
    ['empty', '', null],
    ['only space and invisible characters', ' \n\u200B\uFEFF ', null],
  ])('%s', (_what, input, expected) => {
    expect(cleanDescription(input)).toBe(expected);
  });

  test('never leaves a character the database refuses', () => {
    for (const character of EVERY_FORBIDDEN) {
      const cleaned = cleanDescription(`a${character}b`)!;
      expect(FORBIDDEN.test(cleaned.replaceAll('\n', '')), cleaned).toBe(false);
    }
  });
});

describe('name (R3, C-15)', () => {
  test.each([
    ['empty', ''],
    ['spaces only', '   '],
    ['not text', 5],
    ['missing', undefined],
    ['no letter or digit', '***'],
    ['only joiners', '\u200D\u200C'],
    ['only Hangul fillers', '\u115F\u1160\u3164\uFFA0'],
  ])('%s is refused', (_what, name) => {
    expect(serviceWith({ name })).toEqual({ ok: false, fields: { name: 'Enter a name.' } });
    expect(addonWith({ name })).toEqual({ ok: false, fields: { name: 'Enter a name.' } });
  });

  test.each(['A', '7', '\u6309\u6469', '\u0663'])('%s is a name', (name) => {
    expect(serviceWith({ name }).ok).toBe(true);
  });

  test('255 characters are accepted and 256 are not, counted as the database counts', () => {
    for (const character of ['a', '\u{20000}']) {
      expect(serviceWith({ name: character.repeat(255) }).ok).toBe(true);
      expect(serviceWith({ name: character.repeat(256) })).toEqual({
        ok: false,
        fields: { name: 'Use 255 characters or fewer.' },
      });
    }
    // Counted after cleaning.
    expect(serviceWith({ name: `  ${'a'.repeat(255)}\u200B  ` }).ok).toBe(true);
  });
});

describe('description (R4, C-16)', () => {
  test('2,000 characters and empty are accepted, 2,001 are not', () => {
    expect(serviceWith({ description: '\u{20000}'.repeat(2000) }).ok).toBe(true);
    for (const description of ['', null, '  ']) {
      const result = serviceWith({ description });
      expect(result.ok && result.value.description).toBe(null);
    }
    const tooLong = { description: 'Use 2,000 characters or fewer.' };
    expect(serviceWith({ description: 'a'.repeat(2001) })).toEqual({ ok: false, fields: tooLong });
    expect(addonWith({ description: 'a'.repeat(2001) })).toEqual({ ok: false, fields: tooLong });
  });

  test.each([5, undefined, ['a']])('%s is refused', (description) => {
    expect(serviceWith({ description }).ok).toBe(false);
  });
});

describe('price (R5, C-17)', () => {
  test.each([0, 64950, MAX_PRICE])('%s centavos are accepted', (priceCentavos) => {
    const result = serviceWith({ priceCentavos });
    expect(result.ok && result.value.priceCentavos).toBe(priceCentavos);
  });

  test.each<[unknown, string]>([
    [undefined, 'Enter a price.'],
    [null, 'Enter a price.'],
    ['64950', 'Enter the price in pesos, such as 649 or 649.50.'],
    [NaN, 'Enter the price in pesos, such as 649 or 649.50.'],
    [Infinity, 'Use \u20B199,999,999.99 or less.'],
    [-1, 'The price cannot be below \u20B10.00.'],
    [1.5, 'Use no more than two decimal places.'],
    [MAX_PRICE + 1, 'Use \u20B199,999,999.99 or less.'],
  ])('%s is refused', (priceCentavos, message) => {
    const expected = { ok: false, fields: { priceCentavos: message } };
    expect(serviceWith({ priceCentavos })).toEqual(expected);
    expect(addonWith({ priceCentavos })).toEqual(expected);
  });
});

describe('service length (R6, C-18)', () => {
  test.each([15, 45, 480, null])('%s is accepted', (durationMinutes) => {
    expect(serviceWith({ durationMinutes }).ok).toBe(true);
  });

  test.each<[unknown, string]>([
    [14, 'Enter 15 to 480 minutes.'],
    [481, 'Enter 15 to 480 minutes.'],
    [60.5, 'Enter whole minutes, such as 45.'],
    ['60', 'Enter whole minutes, such as 45.'],
    [undefined, 'Enter whole minutes, such as 45.'],
  ])('%s is refused', (durationMinutes, message) => {
    expect(serviceWith({ durationMinutes })).toEqual({
      ok: false,
      fields: { durationMinutes: message },
    });
  });
});

describe('extra minutes (R7, C-19)', () => {
  test.each([0, 480, null])('%s is accepted and kept', (durationMinutes) => {
    const result = addonWith({ durationMinutes });
    expect(result.ok && result.value.durationMinutes).toBe(durationMinutes);
  });

  test.each<[unknown, string]>([
    [-1, 'Enter 0 to 480 minutes.'],
    [481, 'Enter 0 to 480 minutes.'],
    [0.5, 'Enter whole minutes, such as 30.'],
    [undefined, 'Enter whole minutes, such as 30.'],
  ])('%s is refused', (durationMinutes, message) => {
    expect(addonWith({ durationMinutes })).toEqual({
      ok: false,
      fields: { durationMinutes: message },
    });
  });
});

describe('category, switches and included add-ons (R16, R21, R23)', () => {
  test.each([undefined, '', 'hair', 'Massage', 'toString'])('category %s', (category) => {
    const expected = { ok: false, fields: { category: 'Choose a category.' } };
    expect(serviceWith({ category })).toEqual(expected);
    expect(addonWith({ category })).toEqual(expected);
  });

  test.each(['priceIsFrom', 'includesVipRoom'])('%s must be true or false', (key) => {
    for (const value of [undefined, 'true', 1, null]) {
      const result = serviceWith({ [key]: value });
      expect(!result.ok && Object.keys(result.fields)).toEqual([key]);
    }
  });

  test('a massage service has no "from" price, and may include the VIP Room', () => {
    const result = serviceWith({ priceIsFrom: true });
    expect(!result.ok && Object.keys(result.fields)).toEqual(['priceIsFrom']);
    expect(serviceWith({ includesVipRoom: true }).ok).toBe(true);
  });

  test('a nail service may be "from", with no VIP Room and no included add-ons', () => {
    const nails = { category: 'nails', includedAddonIds: [] };
    expect(serviceWith({ ...nails, priceIsFrom: true }).ok).toBe(true);
    const result = serviceWith({ ...nails, includesVipRoom: true, includedAddonIds: [1] });
    expect(!result.ok && Object.keys(result.fields).sort()).toEqual([
      'includedAddonIds',
      'includesVipRoom',
    ]);
  });

  test.each<[string, unknown]>([
    ['missing', undefined],
    ['null', null],
    ['not a list', 1],
    ['text ids', ['1']],
    ['zero', [0]],
    ['negative', [-1]],
    ['a fraction', [1.5]],
    ['too large to be exact', [2 ** 53]],
    ['a repeat', [3, 3]],
    ['an empty entry', [null]],
    ['a hole', new Array(1)],
    ['51 ids', Array.from({ length: 51 }, (_, i) => i + 1)],
  ])('included add-ons: %s is refused', (_what, includedAddonIds) => {
    const result = serviceWith({ includedAddonIds });
    expect(!result.ok && Object.keys(result.fields)).toEqual(['includedAddonIds']);
  });

  test('none and 50 ids are accepted', () => {
    expect(serviceWith({ includedAddonIds: [] }).ok).toBe(true);
    expect(serviceWith({ includedAddonIds: Array.from({ length: 50 }, (_, i) => i + 1) }).ok).toBe(
      true,
    );
  });
});

describe('the checked value', () => {
  test('holds the contract fields and nothing else, cleaned', () => {
    const extra = { slug: 'x', isActive: true, id: 9, version: 4 };
    expect(checkNewService({ ...service, ...extra, name: ' Made  Up ' })).toEqual({
      ok: true,
      value: service,
    });
    expect(checkNewAddon({ ...addon, ...extra })).toEqual({ ok: true, value: addon });
  });

  test('a change carries the version and no category', () => {
    const serviceFields = { ...service, category: undefined };
    const addonFields = { ...addon, category: undefined };
    expect(checkServiceChange({ ...service, version: 3 })).toEqual({
      ok: true,
      value: { ...serviceFields, version: 3 },
    });
    expect(checkAddonChange({ ...addon, version: 2147483647 })).toEqual({
      ok: true,
      value: { ...addonFields, version: 2147483647 },
    });
  });

  test('a change cannot tell the category, so "from" and VIP Room are left to the database', () => {
    expect(
      checkServiceChange({ ...service, version: 1, priceIsFrom: true, includesVipRoom: true }).ok,
    ).toBe(true);
  });

  test.each([undefined, 0, 1.5, 2147483648, '1'])('a change with version %s is not ok', (version) => {
    expect(checkServiceChange({ ...service, version })).toEqual({ ok: false, fields: {} });
    expect(checkAddonChange({ ...addon, version })).toEqual({ ok: false, fields: {} });
  });

  test('every wrong field is reported at once', () => {
    const result = checkNewService({});
    expect(!result.ok && Object.keys(result.fields).sort()).toEqual(Object.keys(service).sort());
  });
});

describe('parsePesos (UI 4.3)', () => {
  test.each<[string, number]>([
    ['0', 0],
    ['649', 64900],
    ['649.5', 64950],
    ['649.50', 64950],
    ['1.15', 115],
    ['0.07', 7],
    ['  \u20B1649.50 ', 64950],
    ['\u20B1 649', 64900],
    ['1,499.50', 149950],
    ['99,999,999.99', MAX_PRICE],
    ['99999999.99', MAX_PRICE],
    ['007', 700],
  ])('%s', (text, centavos) => {
    expect(parsePesos(text)).toEqual({ ok: true, centavos });
  });

  const NOT_A_NUMBER = 'Enter the price in pesos, such as 649 or 649.50.';
  test.each<[string, string]>([
    ['', 'Enter a price.'],
    ['   ', 'Enter a price.'],
    ['\u20B1', 'Enter a price.'],
    ['abc', NOT_A_NUMBER],
    ['649,50', NOT_A_NUMBER],
    ['1,49.50', NOT_A_NUMBER],
    ['1499,000', NOT_A_NUMBER],
    ['0,001', NOT_A_NUMBER],
    ['649.', NOT_A_NUMBER],
    ['.50', NOT_A_NUMBER],
    ['1e3', NOT_A_NUMBER],
    ['6 49', NOT_A_NUMBER],
    ['-1', 'The price cannot be below \u20B10.00.'],
    ['-0.50', 'The price cannot be below \u20B10.00.'],
    ['10.005', 'Use no more than two decimal places.'],
    ['10.500', 'Use no more than two decimal places.'],
    ['100,000,000', 'Use \u20B199,999,999.99 or less.'],
    ['1'.repeat(400), 'Use \u20B199,999,999.99 or less.'],
  ])('%s is refused', (text, message) => {
    expect(parsePesos(text)).toEqual({ ok: false, message });
  });
});

describe('parseMinutes (UI 4.3)', () => {
  test.each<[string, number | null]>([
    ['', null],
    ['  ', null],
    ['0', 0],
    [' 45 ', 45],
    ['481', 481],
  ])('%s', (text, minutes) => {
    expect(parseMinutes(text)).toEqual({ ok: true, minutes });
  });

  test.each(['60.5', '-1', '1,000', 'an hour', '1e2'])('%s is never rounded or guessed', (text) => {
    expect(parseMinutes(text)).toEqual({ ok: false, message: 'Enter whole minutes, such as 45.' });
    expect(parseMinutes(text, 'extra')).toEqual({
      ok: false,
      message: 'Enter whole minutes, such as 30.',
    });
  });
});

test.each<[number, string]>([
  [0, '\u20B10.00'],
  [7, '\u20B10.07'],
  [64950, '\u20B1649.50'],
  [149900, '\u20B11,499.00'],
  [MAX_PRICE, '\u20B199,999,999.99'],
])('formatPesos(%s)', (centavos, text) => {
  expect(formatPesos(centavos)).toBe(text);
});
