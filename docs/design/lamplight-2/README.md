# Lamplight 2

- **Status:** Waiting for the user's approval. Built on 2026-12-22 after the user liked [Lamplight](../lamplight/README.md) but found it not modern enough.
- **Preview:** open [index.html](index.html) in a browser. The bar at the bottom switches screens and can pretend it is another time of day. It is a design preview, not app code.
- If approved, it replaces Lamplight 1 and the look (section 1 and the shells in section 3) of the [screen spec](../foundation-and-sign-in.md). The spec's fields, messages, validation and flows stay.

## What changed from Lamplight 1

| Part | Now |
| --- | --- |
| Type | One font, Hanken Grotesk. The app must serve it itself |
| Colour | Neutral near-black. Amber only for the chosen time, main buttons and links. Leaf green only for "open now" |
| Homepage opening | The lamp is visible, and the booking planner sits over the photo |
| Timeline | Pick a treatment and move its block. It respects closing time and the 30-minute lead time |
| Booking | Book button in the planner, a fixed one on phones after scrolling past it, and "Choose" on every treatment. The choice carries into sign-in |
| Contact | Messenger, phone, email and Facebook links. Help on sign-in and error pages |
| Staff pages | Light, compact, no photo |
| Navigation | Visible links instead of a drawer |

## Colours

Contrast was calculated with the WCAG 2.x formula.

| Name | Dark (public, customer) | Light (staff) | Lowest contrast |
| --- | --- | --- | --- |
| Background | `#110F0E` | `#F4F4F3` | |
| Surface | `#1D1A18` | `#FFFFFF` | |
| Raised surface | `#2C2724` | `#E9E8E6` | |
| Text | `#F7F3EF` | `#1B1817` | 17.32 on dark background |
| Secondary text | `#B9AFA8` | `#5E5753` | 6.86 dark, 6.44 light background |
| Input edge | `#8C8078` | `#857B75` | 4.51 dark, 4.13 light |
| Link | `#FFB257` | `#844700` | 10.70 dark, 6.62 light |
| Main button | `#1A1206` on `#FFB257` | Same | 10.38 |
| Open now | `#93D3A2` | | 9.96 |

Corners: 16 px panels, 12 px buttons and inputs. Buttons 52 px high; every button is at least 44 px.

## Needs a decision

- **New wording:** "When would you like to come?", "Drag the light to change the time. Open slots are checked after you sign in.", "Sign in to book {treatment}", "Find us in Cuta East", "Go to homepage", "Need help?".
- **Spec changes:** no drawer; the top bar does not stick; a photo on sign-in; "Tropical wellness sanctuary" and "Your calm place, before you arrive." are dropped; "Show" and "Hide" replace the eye icon.
- **Logo:** it hangs from the top edge on white, because no version for dark backgrounds exists. Ask the spa for one.
- **Photos:** all come from the spa's Facebook page. Get permission before publishing.
- **Planner:** it shows opening hours, not real availability. The booking feature must supply that.
- **Not designed yet:** busy staff screens such as schedules, payments and reports, and the colours for booking states.
