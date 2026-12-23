# Lamplight: the look of the new app

- **Status:** Direction chosen by the user on 2026-12-22, from three options. The detailed screens are waiting for the user's approval.
- **Preview:** open [index.html](index.html) in a browser. The bar at the bottom switches screens. It is a design preview, not app code.
- **Options compared:** [Figma file](https://www.figma.com/design/mZMwG9cCTdYa4YHn5aH8jI) (A Lamplight, B Warm stones, C Leaf menu).

The user asked for a new design that does not follow the old app.

## What this replaces

| Document | Replaced | Still applies |
| --- | --- | --- |
| [Screen spec](../foundation-and-sign-in.md) | Section 1.1 to 1.3 (colours, type, shape), the look of the shells in section 3, and "Photo: None" in 3.1 | Fields, wording, validation, states, flows and accessibility rules |
| [Handover brand](../../handover/05-design/brand.md) | Colours, fonts, shape, arched photo, palm lines | Logo care, peso sign |
| [Handover layouts](../../handover/05-design/page-layouts.md) | Public homepage and sign-in layouts | What each page must contain |

## Colours

Contrast was calculated with the WCAG 2.x formula.

| Name | Hex | Use | Contrast |
| --- | --- | --- | --- |
| Night | `#1C0B06` | Page background; text on amber | |
| Umber | `#33150B` | Panels, inputs, menu | |
| Umber light | `#45200F` | Hover, pending button | |
| Lamp cream | `#FFE4C4` | Main text, light button | 15.59 on Night, 13.69 on Umber |
| Soft tan | `#D9AE88` | Secondary text | 9.42 on Night, 8.27 on Umber |
| Amber | `#FFB257` | Main button, links, focus ring | 10.69 on Night, 9.38 on Umber |
| Amber hover | `#FFC680` | Hover | |
| Edge | `#A87650` | Input borders | 4.88 on Night, 4.29 on Umber |
| Error | `#FFD3C7` on `#5C1B14` | Error message | 9.49 |
| Success | `#DDF0C8` on `#2C3B1E` | Success message | 9.92 |
| Information | `#D3E8F5` on `#23343F` | Notices | 10.18 |

## Type and shape

- **Young Serif** for headings. **Hanken Grotesk** for everything else. Both come from Google Fonts. The app must serve them itself.
- Corners: 8 px for buttons and inputs, 14 px for cards, 6 px for timeline bars.
- Buttons 52 px high. Every target is at least 44 px.
- The logo sits on a white plate, with only its empty white margin trimmed.

## Signature: the evening timeline

The homepage shows the opening hours as a bar for each treatment. The bright end is the last visit of the night. Last start = closing time minus duration, so it must be worked out from live hours and durations.

## Open points

- All four spa photos used in the options came from the spa's Facebook page. Get the spa's permission before publishing.
- The homepage is a draft. Its two new headings, "How late can you come?" and "Find us in Cuta East", need approval.
- "Tropical wellness sanctuary" is dropped from the sign-in panel. "Your calm doorway" moves below the heading.
- "Show" and "Hide" text replaces the eye icon on passwords.
- Busy staff screens, such as schedules and payments, are not designed yet.
