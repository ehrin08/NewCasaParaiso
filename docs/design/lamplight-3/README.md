# Lamplight 3

- **Status:** Waiting for the user's approval. Built on 2026-12-22, after the user found [Lamplight 2](../lamplight-2/README.md) too techy for the spa's customers and too static.
- **Preview:** open [index.html](index.html) in a browser. The bar at the bottom switches screens and can pretend it is another time of day. It is a design preview, not app code.
- If approved, it replaces Lamplight 1 and 2, and the look (section 1 and the shells in section 3) of the [screen spec](../foundation-and-sign-in.md). The spec's fields, messages, validation and flows stay.

## The idea

A visit to the spa: the lamp-lit room, then warm towels and stones, then the evening sky, then the garden green of the logo.

| Part | Design |
| --- | --- |
| Type | **Belleza** for headings, **Nunito Sans** for everything else. The app must serve both itself |
| Shape | Pebble-shaped photo, round buttons, no boxes or thin lines around content |
| Booking | Choose a treatment, tap a time, then Book. No slider |
| Sky | The time section is sand before 5:00 PM, brass gold from 5:00 PM and charcoal green from 7:00 PM. The sun moves with the chosen time |
| Staff pages | Light and plain, Nunito Sans only, no movement |

## Movement

The user found the first version still too static, so the movement was made clear on 2026-12-22. The idea: warm steam and spreading lamplight.

| What | How |
| --- | --- |
| Steam | Rises over the opening and sign-in photos, and parts around the pointer. Drawn with WebGL; without it the photo simply has no steam |
| Opening photos | Three real photos, about 6 seconds each. The next one opens like light spreading from the lamp. Each photo drifts slowly |
| Headings and treatments | Come into focus once, as if steam clears |
| Choosing a treatment | The highlight glides to it, and the pebble photo changes |
| Time section | On first view the sun travels from 1:00 PM to the chosen time, and the sky changes with it. Choosing a time moves it again. Small lights twinkle at night |
| Lounge photo | The room lights up when it comes into view |
| Buttons | A ripple spreads from where they are pressed |

"Pause movement" stops the steam, photo changes and loops. People whose device asks for less motion get none of it and see the finished page. Steam and photo changes also stop when off screen.

The photos beside the treatments show the spa's rooms and tools. They do not claim to show that exact treatment.

## Colours

The user liked this version and asked on 2026-12-22 for the colours of the old site. They come from the handover [brand](../../handover/05-design/brand.md), with the darker input edge from the [screen spec](../foundation-and-sign-in.md). Contrast was calculated with the WCAG 2.x formula.

| Name | Hex | Use | Contrast |
| --- | --- | --- | --- |
| Background | `#F5F0E7` | Main background | |
| Paper | `#FFFCF7` | Inputs, chosen treatment, text on dark | |
| Ink | `#232620` | Text | 13.51 on background |
| Muted | `#67675F` | Secondary text | 5.02 on background |
| Cacao | `#7A3E14` | Links, focus ring, text on hero buttons | 7.32 on background |
| Palm | `#4F6A4E` | Main button | 5.99 with white text |
| Palm dark | `#334736` | Button hover, visit section, footer | 9.79 with paper text |
| Palm tint | `#E8F2E5` | Current menu link, light button on green | 8.72 on palm dark |
| Brass light | `#D4AF73` | Early evening sky, evening sun and button | 7.43 with ink text |
| Cacao dark | `#54290E` | Button and small text on brass | 5.99 on brass |
| Charcoal | `#263028` | Evening sky | 13.36 with paper text |
| Input edge | `#8A8071` | Input borders | 3.80 on paper |

Three shades are new, mixed from the old ones: afternoon sky `#EFE0C2`, photo shade `#22150C` and evening time button `#3C493F`.

Before this change the page was towel pink `#F7DCD4` with wine `#3D1512`, brown buttons `#8A3512` and leaf green `#1E4B37`.

Buttons are 46 to 56 px high; every button is at least 44 px.

## Needs a decision

- **New wording:** "What time suits you?", "Choose a treatment, then pick a time that suits you.", "We check for a free therapist after you sign in.", "Pick a time for {treatment}", "Sign in to book {treatment}", "Pause movement", "Go to homepage", "Need help?".
- **Spec changes:** no drawer; the top bar does not stick; a photo on sign-in; "Tropical wellness sanctuary" and "Your calm place, before you arrive." are dropped; "Show" and "Hide" replace the eye icon.
- **Logo:** it hangs from the top edge on white. Ask the spa for a version for dark backgrounds.
- **Photos:** all come from the spa's Facebook page. Get permission before publishing.
- **Times:** they come from opening hours, not real availability. The booking feature must supply that.
- **Not designed yet:** busy staff screens such as schedules, payments and reports, and the colours for booking states.
