# Brand

Colours, type, shape, imagery and logo rules, taken from the current stylesheets. The look is warm, tropical, calm and boutique-hotel light.

## Colours

| Name | Hex | Use |
| --- | --- | --- |
| Cacao | `#7A3E14` | Brand emphasis, small labels, links, secondary button text |
| Cacao dark | `#54290E` | Dark cacao text |
| Palm | `#4F6A4E` | Primary buttons, active states |
| Palm dark | `#334736` | Hover, drawer background |
| Palm tint | `#E8F2E5` | Selected rows, icon circles, soft panels |
| Brass | `#B38745` | Restrained accent, focus ring, badge count. Never small text |
| Brass light | `#D4AF73` | Small text on dark surfaces |
| Sand | `#F3EBDD` | Secondary surfaces, table head tint |
| Paper | `#FFFCF7` | Cards, forms, logo surface |
| Background | `#F5F0E7` | App background (page fades from Paper into it over the top 36rem) |
| Ink | `#232620` | Body text |
| Charcoal | `#263028` | Dark surfaces, dialog backdrop |
| Wood | `#2D332D` | Deep neutral |
| Muted | `#67675F` | Secondary text |
| Border | `#DCD2C2` | Hairline borders |
| Taupe | `#B9AD9C` | Soft neutral |
| Glass | Paper at 82% | Frosted top bar, dock, dialog bars |

### Meaning colours

| Meaning | Text | Background |
| --- | --- | --- |
| Success | `#20482B` | `#E2F1DD` |
| Warning | `#634619` | `#FFEDCA` |
| Danger | `#852E28` (buttons `#A92D23`, hover `#842018`) | `#FFE3DE` |
| Info | `#234761` | `#E0EFFA` |
| Violet (categories) | `#583B7D` | `#EEE5FA` |
| Rose (categories) | `#702C43` | `#FBE3E8` |

Where status colour is used today (always with a text label):

| Item | Colours |
| --- | --- |
| Status badges | Confirmed and completed: success. Cancelled: danger. No-show: warning |
| Customer month calendar | Confirmed: success. Completed: info. Cancelled: danger. No-show: warning |
| Staff week calendar | Colour identifies the **therapist** (success, rose, warning, info, violet, repeating); status is written as text |
| Sentiment | Positive: palm. Neutral: amber. Negative: rose |
| Payment pills | Paid: success. Unpaid: warning |

Rule: keep metric cards, icon chips, header band and tabs in Palm on flat Paper, with Brass as the one accent. No gradient washes or glows inside the workspaces.

## Homepage palette

The public homepage uses slightly different shades: sand `#F6EFE4`, green `#334B39`, brown `#8A4B25`, muted `#62645B`, line `#E3D9C9`, plus Paper. You may unify them with the table above in the rebuild.

## Fonts

| Font | Weights | Use |
| --- | --- | --- |
| Manrope | 400-800 | Everything by default |
| Cormorant Garamond | 600, 700 | Page titles (`h1`) in workspaces; homepage and sign-in headings; booking success title |

Both are free open-source fonts. Use no other font. Card headings, dialog titles and numbers stay in Manrope.

## Type scale

| Element | Size |
| --- | --- |
| Homepage h1 | 3rem to 5.4rem, fluid (48-86 px) |
| Homepage h2 | 2rem to 3.4rem, fluid |
| Workspace page title | 24-30 px |
| Section heading | 18-22 px |
| Body | 16 px where space allows |
| Meaningful text in workspaces | 14 px minimum |
| Field label | 0.82rem bold (0.875rem in workspaces) |
| Button | 0.875rem bold |
| Badge | uppercase, weight 800 |

Headings have letter spacing -0.025em. Uppercase only for short labels, with extra letter spacing. Buttons use sentence case.

## Shape and depth

| Token | Value | Use |
| --- | --- | --- |
| Card radius | 20 px | Cards, dialogs |
| Panel radius | 16 px | Operational panels, tables, toolbars |
| Control radius | 12 px | Inputs, menu links |
| Pill | 999 px | Buttons, badges, chips, tabs, pagination |
| Soft shadow | `0 1px 2px rgba(55,44,32,.04), 0 12px 32px -12px rgba(55,44,32,.12)` | Default cards |
| Card shadow | `0 1px 2px rgba(55,44,32,.05), 0 18px 44px -18px rgba(55,44,32,.18)` | Raised cards, header |
| Lift shadow | `0 26px 70px rgba(45,51,45,.18)` | Dialogs, drawer |

## Spacing

- Workspaces: compact. Gaps 12-16 px, card padding 16 px (20 px for forms).
- Public and sign-in pages: spacious. Section padding 3.25rem to 5.75rem, side gutter 1.25rem to 5rem.
- Content max width 90rem.
- Touch targets 44 px minimum.

## Logo

- File: the current logo JPG with a white background (see [assets](../06-assets/README.md)).
- Do not recolour, crop, stretch, add transparency, gradients or effects.
- Place it on white or Paper only.
- Clear space: about the height of the leaf mark on all sides.
- Minimum width 120 px.
- ASK CLIENT for a vector or transparent original.

## Money

Show money with ₱ everywhere, including labels such as "VIP Room for ₱100.00".

## Signature motif

"Tropical canopy": an arched image frame (large rounded top-left corner) with a few lines of five-leaf palm linework at low opacity. Use it on marketing moments only, not every screen.

## Imagery

- Warm treatment details, anonymous hands, natural linen, dark wood, woven cane, ceramics, a little foliage, believable window light.
- Avoid identifiable faces, clinical gear, many candles, glossy stock style, heavy orange casts, text, other logos.
- Real spa photos keep their original colours and branding.
- Service and add-on thumbnails in the current app are generated illustrations. They do not show the real spa or staff. Do not present them as real.
- Sizes: service cards 16:9 on the homepage, 3:2 in booking. Do not upscale.

## Voice

| Context | Voice | Example |
| --- | --- | --- |
| Public | Warm, restorative | "Reserve your spot. You deserve this." |
| Customer steps | Calm, clear | "Your time and therapist are reserved." |
| Staff and admin | Short, decision-oriented | "Needs attention" |
| Errors | Plain, helpful | "Availability could not be loaded. Try another service or month." |

More in [voice and copy](../01-business/voice-and-copy.md).

Where to look: `08-reference-source/resources/css/app.css`, `08-reference-source/resources/css/landing.css`.
