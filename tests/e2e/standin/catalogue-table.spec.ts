// The tables with the whole starting menu (requirements, section 4): nothing is split.

import type { Page } from '@playwright/test';
import { service } from './catalogue-data.ts';
import { asAdmin, DESKTOP, openAddons, openServices } from './catalogue-helpers.ts';
import { expect, test } from './stand-ins.ts';

test.use({ viewport: DESKTOP });

const WIDTHS = [1024, 1100, 1150, 1200, 1280];

const massage = (
  id: number,
  name: string,
  price: number,
  minutes: number,
  description: string,
  includedAddonIds: number[] = [],
) =>
  service(id, name, {
    priceCentavos: price,
    durationMinutes: minutes,
    description,
    includedAddonIds,
  });

const nails = (id: number, name: string, price: number, minutes: number | null = null) =>
  service(id, name, {
    category: 'nails',
    priceCentavos: price,
    durationMinutes: minutes,
    isActive: false,
  });

const SERVICES = () => [
  massage(1, 'GAIA TOUCH', 49900, 60, 'Signature Full Body Massage with Swedish, Shiatsu, and Traditional Hilot techniques.'),
  massage(2, 'TETHYS FLOW', 64900, 60, 'Signature Full Body Massage with Ventosa and Hot Compress.', [1, 2]),
  massage(3, 'HESTIA WARMTH', 74900, 90, 'Full Body Massage with Ventosa, Hot Stone and Hot Compress for deeper body relief.', [1, 2, 3]),
  {
    ...massage(4, 'AURORA BREEZE', 84900, 120, 'Extended Full Body Massage package with add-ons and VIP Room access.', [1, 2, 3]),
    includesVipRoom: true,
  },
  massage(5, '30-Minute Back Massage', 29900, 30, 'A focused 30-minute massage for the back, shoulders and neck.'),
  nails(6, 'Foot spa', 39900),
  nails(7, 'Manicure', 18900),
  nails(8, 'Pedicure', 18900, 30),
  { ...nails(9, 'Gel Polish Plain', 49900), priceIsFrom: true },
  nails(10, 'Soft Gel Extension Plain', 59900),
  nails(11, "Removal, other's art", 20000),
  nails(12, 'Removal, own art', 15000),
];

const addon = (id: number, name: string, price: number, minutes: number | null, nail = false) => ({
  id,
  version: 1,
  code: `code-${id}`,
  name,
  category: nail ? ('nails' as const) : ('massage' as const),
  description: null,
  priceCentavos: price,
  durationMinutes: minutes,
  isActive: !nail,
});

const ADDONS = () => [
  addon(1, 'Ventosa', 20000, 0),
  addon(2, 'Hot Compress', 20000, 0),
  addon(3, 'Hot Stone', 20000, 0),
  addon(4, '30-Minute Back Massage', 29900, 30),
  addon(5, 'VIP Room', 20000, 0),
  addon(6, "Removal, other's art", 20000, null, true),
  addon(7, 'Removal, own art', 15000, null, true),
];

/** Words (and prices, lengths and button names) that take more than one line. */
const broken = (page: Page) =>
  page.evaluate(() => {
    const lines = (node: Node, from: number, to: number) => {
      const range = document.createRange();
      range.setStart(node, from);
      range.setEnd(node, to);
      return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size;
    };
    const found: string[] = [];
    const walk = document.createTreeWalker(document.querySelector('table')!, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (node.parentElement!.closest('.visually-hidden, .description')) continue;
      // A line may end at a space or after a hyphen, nowhere else.
      for (const word of node.textContent!.matchAll(/[^\s-]+-?/g)) {
        if (lines(node, word.index, word.index + word[0].length) > 1) found.push(word[0]);
      }
    }
    // The description is cut to two lines, so only the lines on show count.
    for (const one of document.querySelectorAll('.description')) {
      const node = one.firstChild!;
      for (const word of node.textContent!.matchAll(/[^\s-]+-?/g)) {
        if (lines(node, word.index, word.index + word[0].length) > 1) found.push(word[0]);
      }
    }
    // A button, a badge, a price and a length are each one line.
    for (const one of document.querySelectorAll('tbody .btn, tbody .badge, tbody td.fixed')) {
      const tops = new Set<number>();
      const texts = document.createTreeWalker(one, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const node = texts.currentNode;
        if (node.parentElement!.closest('.visually-hidden, svg')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const box of range.getClientRects()) tops.add(Math.round(box.top));
      }
      if (tops.size > 1) found.push(`${one.textContent} on ${tops.size} lines`);
    }
    return found;
  });

const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of WIDTHS) {
  test(`C-30 C-34 at ${width} px no button or word is split in either table`, async ({
    page,
    world,
  }) => {
    world.catalogue.services = SERVICES();
    world.catalogue.addons = ADDONS();
    await asAdmin(page);
    await page.setViewportSize({ width, height: 900 });
    await openServices(page);
    await expect(page.getByRole('row')).toHaveCount(13);
    expect(await broken(page), 'services').toEqual([]);
    expect(await sideways(page), 'services').toBe(0);
    await openAddons(page);
    await expect(page.getByRole('row')).toHaveCount(8);
    expect(await broken(page), 'add-ons').toEqual([]);
    expect(await sideways(page), 'add-ons').toBe(0);
  });
}

test('C-34 a 255-character name, with or without spaces, causes no sideways scroll at 1024 px', async ({
  page,
  world,
}) => {
  const solid = 'x'.repeat(255);
  const spaced = 'Restorative Ritual '.repeat(14).slice(0, 255).trim();
  world.catalogue.addons = [...ADDONS(), addon(20, solid, 9_999_999_999, 0)];
  world.catalogue.services = [
    ...SERVICES(),
    { ...massage(30, solid, 9_999_999_999, 480, solid, [20]), priceIsFrom: false },
    massage(31, spaced, 9_999_999_999, 480, solid, [1, 2, 3, 20]),
  ];
  await asAdmin(page);
  await page.setViewportSize({ width: 1024, height: 900 });
  await openServices(page);
  expect(await sideways(page), 'services').toBe(0);
  await openAddons(page);
  expect(await sideways(page), 'add-ons').toBe(0);
});
