# Lamplight 4

- **Status:** Approved by the user on 2026-12-22, with the outlined logo below. Built the same day, after the user liked the opening of [Lamplight 3](../lamplight-3/README.md) and asked for the old site's content below it.
- **Preview:** open [index.html](index.html) in a browser. The bar at the bottom switches screens. It is a design preview, not app code.
- **Same as Lamplight 3:** the opening, fonts, colours, sign-in pages, home pages and error pages. Its colour table still applies.
- It replaces Lamplight 1 to 3 and the look (section 1 and the shells in section 3) of the [screen spec](../foundation-and-sign-in.md). The spec's fields, messages, validation and flows stay.

## Logo

The user asked for the white box to go. [casa-paraiso-logo-outline.webp](../logo/casa-paraiso-logo-outline.webp) (and `.png`) is the same logo with a white line around every letter and leaf, on a clear background. It was made from the 500 px handover file, which stays unchanged. This replaces the handover rule against transparency and effects. A vector file from the spa would be sharper at large sizes.

## Homepage sections

Order and wording come from the handover [page layouts](../../handover/05-design/page-layouts.md) and [voice and copy](../../handover/01-business/voice-and-copy.md).

| # | Section | Content |
| --- | --- | --- |
| 1 | Opening | Unchanged from Lamplight 3. The menu gains "About" and "How it works" on wide screens. "Book an appointment" goes to sign-in |
| 2 | Facts strip | Open every day, hours, lowest price |
| 3 | About | "A place to pause." with the fallback text and a photo |
| 4 | Treatments | Five photo cards, then one booking button |
| 5 | How it works | Photo and three steps |
| 6 | Add-ons | Five add-ons with prices |
| 7 | Visit & contact | Green card with hours, address, landmark, phones and three buttons, beside the lounge photo |
| 8 | Footer | Logo, section links, copyright |

On phones a Book button stays at the bottom between the opening and the contact section.

## Changed from the old wording

| Where | Change | Why |
| --- | --- | --- |
| TETHYS FLOW, HESTIA WARMTH | Name the included add-ons instead of "add-on options" | [Decision 0002](../../decisions/0002-pre-build-decisions.md): they are in the price |
| How it works, step 1 | "Sign in" instead of "Log in" | Matches the rest of the app |
| Prices | ₱ instead of PHP | Handover brand rule |
| Contact | Both phone numbers added | Decision 0002 |
| Treatments | No Pedicure | Nail services stay switched off until their durations are confirmed |

## Movement

Steam and changing photos in the opening, headings and cards that come into focus once, a pebble photo that slowly changes shape, and photos that light up when they come into view. "Pause movement" stops the loops. People whose device asks for less motion see a still page. The sky and time picker of Lamplight 3 are not used here; they could return in the booking feature.

## Needs a decision

- **Illustrations:** the massage, hot compress, hot stone and ventosa pictures are generated, not photos of the spa ([assets](../../handover/06-assets/README.md)). Real photos would be better.
- **Towel photo:** the 30-Minute Back Massage card uses `casa-towel-detail-720.webp`, whose source the handover marks ASK CLIENT.
- **Facebook photos:** settled. The user confirmed the spa's permission on 2026-12-23. Pictures inside the posters may still be stock photos: see [photos](../photos/README.md).
- **About:** the company history and team are ASK CLIENT. Until then the short text shows.
- **VIP Room and AURORA BREEZE** show a treatment room photo. Confirm it is that room, or replace it.
- **Not designed yet:** busy staff screens such as schedules, payments and reports.
