# Screen spec: Foundation and sign-in

- **Status:** Approved by the user on 2026-12-22, including the wording marked (P). **The look changed the same day:** the user approved [Lamplight 4](lamplight-4/README.md), and sections 1 to 3, 5.4, 5.7 and 5.8 now follow it. Fields, messages, validation, states and flows did not change.
- **Date:** 2026-12-22
- **Added 2026-12-23:** "Continue with Google", approved by the user (sections 1.5, 2.3, 3.6, 5.9, and lines in 5.1, 5.3, 5.4, 5.6, 6 and 9). Also settles "Pause movement" and steam on the signed-out photo (1.5). The user approved the wording marked (P) in these additions the same day.
- **Requirements:** [foundation-and-sign-in](../requirements/foundation-and-sign-in.md). "AC-n" and "section 7" refer to it.
- **Sources:** handover [brand](../handover/05-design/brand.md), [components](../handover/05-design/components.md), [page layouts](../handover/05-design/page-layouts.md), [screens](../handover/02-product/screens.md), [voice and copy](../handover/01-business/voice-and-copy.md), [assets](../handover/06-assets/README.md), and [0002](../decisions/0002-pre-build-decisions.md).
- **Technical design:** [0003](../decisions/0003-foundation-and-sign-in-design.md). It answers section 9.
- **Look to match:** the [clickable preview](lamplight-4/index.html). It is a drawing, not code to copy: it uses inline scripts and Google Fonts, which our security policy blocks.
- **(P)** marks wording first proposed here, since approved. Section 7 wording is used exactly. Other quoted text comes from the handover.
- `{braces}` marks a value filled in by the app.

## 1. Design tokens

No inline scripts, no `style` attributes. Style with stylesheets and class names. Fonts, logo and icons are served by the app.

### 1.1 Colours

| Token | Hex | Use |
| --- | --- | --- |
| `bg` | `#F5F0E7` | Page background, flat |
| `paper` | `#FFFCF7` | Inputs, cards, text on dark |
| `ink` | `#232620` | Text |
| `muted` | `#67675F` | Secondary text |
| `cacao` | `#7A3E14` | Links, focus ring on light |
| `palm` | `#4F6A4E` | Primary button |
| `palm-dark` | `#334736` | Primary hover |
| `palm-tint` | `#E8F2E5` | Current menu link, secondary hover |
| `brass-light` | `#D4AF73` | Focus ring on dark |
| `border` | `#DCD2C2` | Decorative hairlines only |
| `field-edge` | `#8A8071` | Input and secondary button borders |
| `photo-shade` | `#22150C` | Shade over photos |
| `danger-text` / `danger-bg` / `danger-edge` | `#852E28` / `#FFE3DE` / `#A92D23` | Errors |
| `success-text` / `success-bg` | `#20482B` / `#E2F1DD` | Success |
| `info-text` / `info-bg` | `#234761` / `#E0EFFA` | Information |

Staff pages (everyone except customers) use a plainer set: `bg` `#F6F6F3`, surface `#FFFFFF`, `muted` `#5F6059`, `border` `#DDDDD6`. The rest is the same.

### 1.2 Contrast

Calculated with the WCAG 2.x formula.

| Pair | Ratio | Needs |
| --- | --- | --- |
| `ink` on `bg` | 13.51 | 4.5 |
| `muted` on `bg` | 5.02 | 4.5 |
| Staff `muted` on staff `bg` | 5.87 | 4.5 |
| `cacao` on `bg` | 7.32 | 4.5 |
| White on `palm` | 5.99 | 4.5 |
| `danger-text` on `danger-bg` / `bg` | 7.15 / 7.65 | 4.5 |
| `success-text` on `success-bg` | 8.83 | 4.5 |
| `info-text` on `info-bg` | 8.34 | 4.5 |
| `field-edge` on `paper` | 3.80 | 3 |

### 1.3 Type, spacing, shape

| Item | Value |
| --- | --- |
| Fonts | Belleza 400 for `h1` to `h3` on public, sign-in, customer and error pages. Nunito Sans 400, 600, 700 for everything else, and for all staff text. Self-hosted, including the ₱ sign |
| `h1` | Sign-in 34 to 48 px, customer home 36 to 60 px, error pages 36 to 56 px, staff 28 px bold |
| Body and input text | 17 px, line height 1.6 |
| Labels and buttons | 17 px bold, 16 px in small buttons. Sentence case |
| Help and error text | 15 px |
| Radius | Input and alert 18 px. Buttons fully round. Customer card 40 px (32 px on phones). Staff card 18 px |
| Shadow | None |
| Targets | Buttons 56 px high, inputs 54 px, small buttons 46 px, everything else at least 44 x 44 px |
| Focus | `:focus-visible`: 3 px solid outline, 3 px offset. Never removed |
| Motion | See 1.4 |

### 1.4 Movement

| Where | What |
| --- | --- |
| Sign-in photo | Slow zoom, soft lamp glow and light steam. Steam is optional: if WebGL is missing, show the photo alone |
| Buttons | Colour change, and a ripple where pressed |
| Staff and error pages | None beyond button feedback |

With `prefers-reduced-motion`, show everything still. Stop loops when the tab is hidden or the photo is off screen. The sign-in photo loops for longer than 5 seconds, so it needs a "Pause movement" button (P), which the preview shows only on the homepage.

### 1.5 Signed-out photo: this build

This settles the "Sign-in photo" row in 1.4.

- **Steam is left out of this build.** No canvas and no WebGL. The slow zoom and the lamp glow stay.
- **"Pause movement" button** (P) on every signed-out screen that shows the photo, including 5.9.

| Item | Spec |
| --- | --- |
| Element | `<button type="button">` over the photo, in the shell header, above the image layers |
| Desktop (1024 px and up) | Bottom left of the photo column: left edge in line with the logo, 24 px from the bottom. The curve is at the lower right, so nothing is clipped |
| Below 1024 px | Bottom left of the 210 px photo: 12 px from the left and bottom. It must not overlap the logo, including at 320 px |
| Look | At least 44 px high, 16 px side padding, fully round. Solid `photo-shade` fill (no transparency), `paper` text, 15 px, 600 |
| Focus | 3 px `brass-light` outline drawn inside the button (`outline-offset: -5px`), so it is not clipped and always sits on the dark fill |
| Label | "Pause movement" (P) while moving, "Play movement" (P) while paused. The label is the state, so no `aria-pressed`. Focus stays on the button |
| Effect | Pauses the zoom and glow where they are (a class on the photo container). Play resumes. The choice lasts while the app stays open, across signed-out screens. It is not stored |
| Reduced motion | The photo is still and the button is hidden with `display: none`, so it is out of the tab order |
| Tab order | After the skip link, before `<main>` |

## 2. Shared parts

| Part | Spec |
| --- | --- |
| Skip link | "Skip to main content", first focusable item, visible on focus. Target is `<main>` |
| Primary button | `palm`, white text, full width inside forms, 56 px high |
| Secondary button | No fill, `field-edge` hairline, `ink` text |
| Text link | `cacao`, underlined |
| Field | Label above. Optional help below the label. Input 54 px, `field-edge` border. Error below, `danger-text`, with a "!" icon |
| Password field | Input with a "Show" / "Hide" text button inside at the right. Accessible name "Show password" (P) or "Show confirm password" (P), changing to "Hide password" or "Hide confirm password" (P) with the visible text. No `aria-pressed`, because the name already gives the state. `type="button"` |
| Form alert | Box above the first field, tone by meaning, icon plus text. Errors `role="alert"`; notices `role="status"`. `tabindex="-1"` so it can take focus |
| Pending button | Text changes (for example "Signing in..."), `aria-disabled="true"`, full opacity. Further presses do nothing. Fields stay readable |
| Toast | Existing pattern: top centre, 6 s, pauses on hover and focus, close button, announced politely |
| Loading pill | "Loading" with a thin bar at the top, shown after 300 ms |
| Empty state | Plain `paper` card (white for staff), title, one sentence. No icon |

### 2.1 Forms: rules for every form

| Topic | Rule |
| --- | --- |
| Validation | The app shows messages, not the browser (`novalidate`) |
| On blur | Check only if the field has a value. An untouched empty field shows nothing. When the person leaves the field by pressing something else, show the message after that press, so the button or link does not move from under the finger |
| On submit | Check all fields. Focus the first invalid field |
| After an error | Re-check that field on each change. Remove the message once valid |
| Accessibility | Invalid input has `aria-invalid="true"` and `aria-describedby` pointing to its error. Required inputs have `aria-required="true"` |
| Length limits | Do **not** set `maxlength`. It cuts text silently; show the message instead |
| Trimming | Trim name, email and phone. Spaces only counts as empty. Lower-case the email before sending |
| Enter key | Submits the form |
| Paste, password managers | Never blocked |

### 2.2 Errors that can happen on any form

The form keeps every value unless a screen says otherwise. Focus moves to the form alert.

| Case | Alert text |
| --- | --- |
| Request limit hit (AC-24) | "Too many requests were sent." then "Wait a little, then try again." (P) |
| Network failure, offline, or service down | "This service is not available right now." then "Check your connection, then try again." (P) |
| Unexpected error | "We could not complete that request." then "Reference code: {code}" (P) |

Never show provider error text or codes.

**Two different limits.** A limit on how often this device may make requests shows the 429 text. A limit on **sending email** (60 seconds per person, or the hourly limit) is never shown: the screen behaves as if the email was sent (AC-17, AC-28). This also applies to sign-up, and to a failure to send the email.

### 2.3 Continue with Google

Used on Sign up (5.1) and Sign in (5.4) only.

**Setting.** Show the button and divider only when the app setting `VITE_GOOGLE_SIGN_IN` is exactly `on`. Otherwise render neither, and leave no space.

**Order on the screen:** headings, then any notice or form alert, then the Google button, the "or" divider, the form. The form alert therefore sits above the Google button. Spacing: 28 px above the button, 18 px above and below the divider (it replaces the form's usual top margin).

**Button**

| Item | Spec |
| --- | --- |
| Element | `<button type="button">`, outside the `<form>`, so Enter in a field never presses it |
| Text | "Continue with Google" |
| Style | Google's light button: `#FFFFFF` fill, 1 px `#747775` border inside, `#1F1F1F` 17 px bold text, fully round. Hover `#F2F2F2`. Full width, 56 px high |
| Content | Mark, 12 px gap, text, centred as one group. Text may wrap at 320 px; the mark does not shrink |
| Mark | Google's standard multi-colour G, 20 x 20 px, as inline SVG with `aria-hidden="true"` and `focusable="false"`. It sits straight on the white button, with no circle |
| Branding | The four colours are fixed: no recolouring, one-colour version, tint, filter or opacity, in any state. Do not stretch or redraw it |
| Focus | Standard: 3 px `cacao` outline, 3 px offset |
| CAPTCHA | None. Pressing it does not check the form fields or touch the widget |

Use this SVG. Set the size with a class. `fill` attributes are allowed; no `style` attribute, outside image or Google script.

```html
<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
</svg>
```

**Pressing it** leaves this tab (no pop-up) for Google's page, which always asks which account to use. Google returns to `/google-callback` (5.9).

| State | Behaviour |
| --- | --- |
| Pending | Text "Opening Google..." (P), mark stays. `aria-disabled="true"`, full opacity, further presses do nothing. Focus stays on it |
| Rest of the form while pending | The submit button keeps its label and gets `aria-disabled="true"`; clicking it or pressing Enter does nothing. Fields stay readable and editable and show no new validation. Password fields are emptied at once. Every other field is emptied when the page is left, so the Back button cannot bring typed details back. CAPTCHA and links are unchanged. An old form alert or notice is removed |
| While the password form is pending | The Google button gets `aria-disabled="true"` |
| Offline, or the redirect cannot start | Do not leave. Show the network failure alert from 2.2, focus it, restore both buttons |
| Still on the page after 10 seconds (P) | Same as above |
| Back from Google's page | If the browser restores the old page (`pageshow`, persisted), reset both buttons to their normal state. No alert |

**Divider**

| Item | Spec |
| --- | --- |
| Content | The visible word "or", `muted`, 15 px, centred, with a 1 px `border` line on each side |
| Accessibility | A plain `<p>` with the text "or", which screen readers read. The lines are CSS pseudo-elements. No `<hr>` or `role="separator"`, which would hide or repeat the word. Not focusable |

## 3. Shells

The business name is "Casa Paraiso Body and Wellness Spa" on every screen (AC-53). Browser titles are "{Page} | Casa Paraiso Body and Wellness Spa".

### 3.1 Signed-out shell

Used by sign-up, check your email, link result, sign in, forgot password, reset password.

| Width | Layout |
| --- | --- |
| Below 1024 px | Photo 210 px high at the top with a large curve at its lower right corner, then business name and form (max 27rem) on `bg` |
| 1024 px and up | Two columns, about 48/52. Left: the photo at full height, staying in place, with the same curve. Right: business name and form (max 27rem), centred |

| Item | Spec |
| --- | --- |
| Logo | [casa-paraiso-logo-outline.webp](logo/casa-paraiso-logo-outline.webp): the same logo with a white line around every letter and leaf. Over the photo, top left, 204 x 70 px, or 126 x 44 px below 768 px. The user asked for this on 2026-12-22. It replaces the white plate |
| Logo link | None while the homepage is not built. Later it goes to the homepage. Until then `alt=""`, because the name follows as text |
| Business name | Text, 15 px bold, `muted`, above the heading |
| Photo | `treatment-room-amber-light` from the [handover photos](../handover/06-assets/README.md), decorative. **Needs the spa's permission before launch** |
| Help | Under each form (P): "Need help?" with "Message us" (Messenger) and 0960 6788 539 |
| Slogans | "Tropical wellness sanctuary" and "Your calm place, before you arrive." are no longer used |
| Footer | None. No links to unbuilt pages |

### 3.2 Signed-in shell

Used by the four home pages, and by 403 and 404 for signed-in people.

| Area | Below 768 px | 768 px and up |
| --- | --- | --- |
| Top bar (`paper`, white for staff, hairline below for staff) | Three rows: business name; name and role with "Sign out" at the right; the menu link | One row: business name, menu link, then at the right name, role label and "Sign out" |

- The bar scrolls away with the page. It is not sticky.
- No logo image in the bar.
- No bell, avatar menu, account menu or customer bottom dock yet. Their pages do not exist.
- A long name shows on one line with an ellipsis; the full name stays in the accessible text.
- Name, role label and "Sign out" are always visible without opening anything (AC-40).

**Menu.** Visible links in `<nav aria-label="Main">`, no drawer. One link now: "My appointments" for customers, "Today" for everyone else, with `aria-current="page"` and a `palm-tint` background. Choose a pattern for longer menus when the next pages are designed.

**Role labels**

| Role | Label |
| --- | --- |
| `super_admin` | Owner |
| `admin` | Administrator |
| `receptionist` | Receptionist |
| `therapist` | **Spa specialist** |
| `customer` | Customer |

### 3.3 The neutral label (proposed)

Nail staff and massage therapists share the `therapist` role ([0002](../decisions/0002-pre-build-decisions.md)). "Spa specialist" is proposed because it fits both. Keep it in one place in the code so it can change easily. The role name in data and addresses stays `therapist`.

| Where | Now or later |
| --- | --- |
| Role label in the top bar and identity strip | Now |
| Small label on their home page | Now |
| Their home page title is "Your day" (P), so no "Therapist" appears | Now |
| Staff lists, booking choice, schedules, commissions, reports that show both kinds | Later features |

### 3.4 Focus and announcements on every page change

- Set the browser title.
- Move focus to the `h1` (`tabindex="-1"`). If the page arrives with a notice (inactive, signed out, link problem), focus the notice instead.
- Tab order follows reading order: skip link, shell, main.

### 3.5 First load

While the app checks who is signed in, show only `bg`, the business name and the loading pill. No protected content and no sign-in form may flash first (AC-23, AC-45). The stored role never decides what to show; the server's answer does.

### 3.6 Browser titles

`{Page}` in "{Page} | Casa Paraiso Body and Wellness Spa", for the signed-out screens (P):

| Screen | `{Page}` |
| --- | --- |
| Sign up | "Sign up" |
| Check your email | "Check your email" |
| Confirm your email | "Confirm your email" |
| Sign in | "Sign in" |
| Forgot password | "Forgot password" |
| Reset password | "Set a new password" |
| Link not valid | "Link not valid" |
| `/google-callback` | "Signing you in" |

Home pages use 5.7.

## 4. CAPTCHA

| Topic | Spec |
| --- | --- |
| Forms | Sign up, Sign in, Forgot password, and every "Send it again" (sections 5.2 and 5.3) |
| Position | Between the last field and the submit button |
| No site key set | No widget and no empty space |
| Width | Flexible size, filling the card. Below 340 px page width use the compact size. The 12 px page and 16 px card padding leave about 300 px at 360 px |
| Loading | Reserve 65 px. Show "Loading security check..." (P) |
| Cannot load (blocked, offline, no answer in 10 s) | Alert in its place: "The security check could not load. Check your connection or content blocker, then try again." (P) with a "Try again" (P) button that reloads the widget only. Fields keep their values |
| Submit without a token | Button stays enabled. Nothing is sent. Message under the widget: "Complete the security check, then submit again." (P). Focus the widget area |
| Token expired or challenge failed | Reset the widget. "The security check expired. Please complete it again." (P) |
| Server rejects the token | In the form alert: "The security check did not pass. Please try again." (P). Reset the widget |
| After every submit | Reset the widget. A token is used once |
| Naming | The widget's container is a group labelled "Security check" (P) |

The Tech Lead confirms the provider and that its widget works under the content security policy.

## 5. Screens

### 5.1 Sign up

**Heading (`h1`):** "Create your spa account"
**Intro:** "Register as a customer of Casa Paraiso." (P) The handover line mentions appointments, which are not built.

"Continue with Google" and the "or" divider (2.3) sit between the intro and the form.

| # | Label | Type | `autocomplete` | Other attributes | Help |
| --- | --- | --- | --- | --- | --- |
| 1 | Name | `text` | `name` | `autocapitalize="words"` | |
| 2 | Email | `email` | `email` | `autocapitalize="none"`, `spellcheck="false"` | |
| 3 | Phone (optional) | `tel` | `tel` | | |
| 4 | Password | `password` | `new-password` | show/hide | "At least 8 characters." (P) |
| 5 | Confirm password | `password` | `new-password` | show/hide | |

Then CAPTCHA, then primary button "Create account" (P), pending "Creating account..." (P).
Below the card: "Already have an account?" (P) with link "Sign in".

| Field | Condition | Message |
| --- | --- | --- |
| Name | Empty | "Enter your name." (P) |
| Name | Over 255 | "Use 255 characters or fewer." (P) |
| Email | Empty | "Enter your email." (P) |
| Email | Not an email | "Enter a valid email address." (P) |
| Phone | Over 30 | "Use 30 characters or fewer." (P) |
| Password | Empty | "Enter a password." (P) |
| Password | Under 8 | "Use at least 8 characters." |
| Password | Over 72 bytes | "This password is too long. Use a shorter one." (P) |
| Confirm password | Empty | "Enter the password again." (P) |
| Confirm password | Different | "The passwords do not match." |

No rule on the phone format.

| State | Behaviour |
| --- | --- |
| Loading | Pending button |
| Empty | Blank fields. No pre-filled values |
| Success | Go to Check your email (variant A). Same result for a new or an existing email (AC-16) |
| Error | Section 2.2. Name, email, phone stay (AC-11) |
| Signed in already | Go to own home (AC-44) |

No privacy link and no consent box: the privacy page is not built (requirements, section 3).

### 5.2 Check your email

**Heading:** "Check your email"

| Variant | Arrives from | Body (P) |
| --- | --- | --- |
| A | Sign up | "If your account needs to be verified, we sent a link to {email}. Open it within 60 minutes." |
| B | Sign in with an unverified account (AC-21) | "Your email is not verified yet. Open the link we sent to {email}, or send a new one." |
| C | Reload or direct visit, email not known | "Enter your email to send the verification link again." |

| Order | Item |
| --- | --- |
| 1 | Body text. A long email wraps |
| 2 | Variant C only: Email field (as on Sign up, same messages) |
| 3 | CAPTCHA |
| 4 | Primary button "Send it again", pending "Sending..." (P) |
| 5 | "No email? Check your spam folder, or try Forgot password." with "Forgot password" linked |
| 6 | Link "Back to sign in" (P) |

Never put the email in the address bar.

| State | Behaviour |
| --- | --- |
| Loading | Pending button |
| Success | Success alert "Verification link sent." for any address. Button becomes unavailable for 60 seconds, also after leaving the screen and coming back, with text under it: "You can send again in {n} seconds." (P). The count is not announced each second. Then the button returns |
| Email limit | Same as success (AC-17) |
| Error | Section 2.2 |
| Signed in already | Go to own home |

### 5.3 Confirm your email (from the email link)

The link opens this screen on any device. Opening it changes nothing. The account is verified only after the right email and password are entered (AC-13).

**Heading:** "Confirm your email" (P)
**Intro:** "Enter the email and password you signed up with." (P)

Email and Password fields, as on Sign in. Then CAPTCHA and primary "Confirm email" (P), pending "Confirming..." (P). Link "Already verified? Sign in." (P).

| State | Behaviour |
| --- | --- |
| Ready | The form shows at once |
| Success | Go to the role's home, signed in |
| Already verified, right details | Same as success |
| Wrong details | Error alert "The email or password is not correct." then "If you did not choose this password, use Forgot password." (P), with "Forgot password" linked. Keep email, clear password |
| Inactive | As on Sign in |
| Expired or used link (AC-18) | Heading "Link not valid" (P). Error alert "This link is no longer valid. Request a new one." Email field, CAPTCHA, "Send it again" (same results as 5.2). Link "Sign in" |
| Network, limit, other | Section 2.2. Keep both values |

A link with missing or broken parts shows "Link not valid" at once.

**Email links on a shared device** (this screen and 5.6, decided 2026-12-24)

| Case | Behaviour |
| --- | --- |
| Another person is signed in here | The link screen still shows. Its links to Sign in and Forgot password, and the screens after them, stay signed-out screens until someone signs in. This is an exception to "Signed in already" in 5.2, 5.4 and 5.5: otherwise the person would land on someone else's page |
| Their session | Opening a link never ends it, or anyone could sign staff out by sending a link. It ends, here and on the server, when the new person is signed in |
| Reload, or Back to the link screen | "Link not valid" with empty fields, so the next person cannot use a link left open. Opening the email link again works while it is unused |
| Reload on a screen after it, Back then Forward, or Back past Google's page after a cancel | Goes to the home page of the person still signed in here. Accepted: they never signed out, so typing the address shows the same page. The rule above guides people who follow the links; it does not hide a session that is still open |
| Cancelling Google, or one Back from Google's page | Stays on the signed-out screens |
| A second link in the same tab | Starts afresh with empty fields |
| Any signed-out form left by a full page load, then Back | Every field is empty, so a typed name, email, phone or password cannot reach the next person |

### 5.4 Sign in

**Heading:** "Welcome to Casa Paraiso"
**Line under it:** "Your calm doorway"

"Continue with Google" and the "or" divider (2.3) sit between the line (and any notice or alert) and the form.

| # | Label | Type | `autocomplete` | Other |
| --- | --- | --- | --- | --- |
| 1 | Email | `email` | `username` | `autocapitalize="none"`, `spellcheck="false"` |
| 2 | Password | `password` | `current-password` | show/hide |

Link "Forgot password?" sits under the password field, right aligned, after it in tab order. Then CAPTCHA, primary "Sign in", pending "Signing in..." (P). Below the card: "New here?" (P) with link "Create an account" (P).

| Field | Condition | Message |
| --- | --- | --- |
| Email | Empty / not an email | "Enter your email." (P) / "Enter a valid email address." (P) |
| Password | Empty | "Enter your password." (P) |

No length rule on this password.

| Result | Behaviour |
| --- | --- |
| Right details, verified, active | Go to the role's home (AC-19, AC-39) |
| Wrong password or unknown email | Error alert "The email or password is not correct." Keep email, clear password, focus the alert (AC-20) |
| Right password, unverified | Check your email, variant B (AC-21) |
| Right password, inactive | Error alert "This account is inactive. Please contact an administrator." Clear password. No session stays (AC-22) |
| Other errors | Section 2.2. Keep both fields |
| Signed in already | Go to own home (AC-44) |

The Forgot password link carries the typed email over in memory, not in the address. A carried email is forgotten once the person leaves the screen it was carried to, here and on Check your email, so the next person on a shared device cannot find it with Back.

**Notices at the top of this screen**

| Reason | Tone | Text |
| --- | --- | --- |
| Inactivity (AC-33, AC-37) | Info | "You were signed out after 120 minutes without activity. Please sign in again." |
| Account switched off (AC-38) | Error | "This account is inactive. Please contact an administrator." |
| Session ended for another reason | Info | "Your session has ended. Please sign in again." (P) |
| Google sign-in cancelled or failed (5.9) | Error | "Google sign-in could not be completed. Please try again." |

A notice shows once. It is gone after a reload or a new submit.

### 5.5 Forgot password

**Heading:** "Reset your password"
**Intro:** "Enter your email and we will send a secure password reset link."

One field: Email (`email`, `autocomplete="email"`, same messages as Sign up). CAPTCHA. Primary "Send reset link" (P), pending "Sending..." (P). Link "Back to sign in" (P).

| State | Behaviour |
| --- | --- |
| Loading | Pending button |
| Success | Success alert "If an account exists for that email, a password reset link has been sent." Same for every email and for any email-sending limit (AC-28). The field keeps the value. The button is unavailable for 60 seconds with "You can send again in {n} seconds." (P) |
| Error | Section 2.2 |
| Signed in already | Go to own home (P) |

### 5.6 Reset password (from the email link)

Signed-out shell. Opening the link must not open any app page or show the signed-in shell until the new password is saved. Leaving without saving leaves the person signed out.

**Heading:** "Set a new password" (P)

| # | Label | Type | `autocomplete` | Help |
| --- | --- | --- | --- | --- |
| 1 | New password | `password` | `new-password` | "At least 8 characters." (P) |
| 2 | Confirm new password | `password` | `new-password` | |

Both have show/hide. Primary "Save password" (P), pending "Saving..." (P). No CAPTCHA. Password messages are those of Sign up.

| State | Behaviour |
| --- | --- |
| Ready | The form shows at once. Whether the link is valid is known only when "Save password" is pressed |
| Expired or used link (AC-27, AC-32), or a link with missing parts | Heading "Link not valid" (P). Error alert "This link is no longer valid. Request a new one." Primary "Request a new link" (P) to Forgot password. Link "Sign in". No fields |
| Same as old password (if refused) | On field 1: "Choose a password you have not used for this account." (P). Exception: if the first save got no answer and the same password is then refused as already used, it counts as saved, because the app cannot tell whether the first request arrived |
| Success, active | Go to the role's home, signed in, with toast "Password updated." (AC-26) |
| Success, inactive | Go to Sign in with the inactive notice (AC-30) |
| Network, limit, other | Section 2.2. Keep both values |

### 5.7 Home pages

Signed-in shell. Each has an `h1`, one line under it, and one empty state card. The line joins the label and subtitle below, for example "{date}. You are signed in." On My appointments it is only "You are signed in.", because the menu already names the page. Customer pages use Belleza; staff pages use Nunito Sans. No counts, charts, tables, sample names or buttons for unbuilt features.

| Page (browser title) | Roles | Small label | `h1` | Subtitle |
| --- | --- | --- | --- | --- |
| Admin Today | Owner, Administrator | Today's date | "Today at Casa Paraiso" | "You are signed in." (P) |
| Reception Today | Receptionist | Today's date | "Reception Today" (P) | "You are signed in." (P) |
| Therapist Today: title the page "Your day" | Spa specialist | "Spa specialist · {date}" (P) | "Your day" (P) | "You are signed in." (P) |
| My appointments | Customer | "My appointments" | "A little time for yourself." | "You are signed in." (P) |

Date format: "Tuesday, December 22, 2026", Philippine time (Asia/Manila).

| Page | Empty state title (P) | Sentence (P) |
| --- | --- | --- |
| Admin, Reception, Spa specialist | "Nothing to show yet" | "This page does not show any information yet." |
| My appointments | "Nothing to show yet" | "Appointments are not shown here yet." |

Do not say "No appointments today". The app cannot know that yet.

| State | Behaviour |
| --- | --- |
| Loading | Shell with loading pill in `<main>`. Name and role appear only from the server's answer |
| Success / empty | Header band and empty state card (they are the same here) |
| Not allowed (AC-41) | 403 page |
| Signed out (AC-43) | 401 page |
| Limit, error, service down | 429, 500 or 503 page |

### 5.8 Error pages

No card. A centred column (max 36rem), left aligned: "Error {number}" (`muted`), `h1` with the exact text, one line of help, actions, then "Reference code: {code}" (P) in selectable text. No technical details.

| Status | `h1` (exact) | Help line (P) | Primary action | Secondary |
| --- | --- | --- | --- | --- |
| 401 | Please sign in. | "Sign in to open this page." | "Sign in" | |
| 403 | You do not have access to this page. | "Your account cannot open it." | "Go to my home page" (P) | |
| 404 | We could not find that page. | "Check the address." | Signed in: "Go to my home page" (P). Signed out: "Sign in" | |
| 429 | Too many requests were sent. | "Wait a little, then try again." | "Try again" (P) | Way home, as for 404 |
| 500 | We could not complete that request. | "Try again. If it keeps happening, tell the spa the reference code." For codes starting `B-`: "Try again. If it keeps happening, tell the spa what you were doing." | "Try again" (P) | Way home |
| 503 | This service is not available right now. | "Please try again later." | "Try again" (P) | Way home |

| Topic | Rule |
| --- | --- |
| Shell | 401, 429, 500, 503: signed-out layout (one column is enough). 403, 404: signed-in shell when signed in, else signed-out |
| After signing in from 401 | Go to the role's home page |
| Reference code | Use the code from the server's answer. If there is none (401 without a request, unknown address, app crash), the app makes a short random code. Monospace not needed |
| App crash (AC-52) | A catch-all shows the 500 page. It must work without any server data. "Try again" reloads |
| Account with no profile | 403 page. Primary action is "Sign out", because there is no home page |
| "Try again" | Reloads the same address. Show the pending button while it runs |
| States | No loading or empty state. The page is the error state |

If scripts are off, show the business name and "Turn on JavaScript to use this app." (P).

### 5.9 Return from Google (`/google-callback`)

A waiting screen in the signed-out shell. It has no form, no actions of its own and no "Need help?" line. It is shown at once, in place of the first-load screen (3.5).

| Order | Item |
| --- | --- |
| 1 | Business name |
| 2 | `h1` "Signing you in" (P), same style as Sign in |
| 3 | A `role="status"` line: "Please wait a moment." (P) |
| 4 | The loading pill (section 2), shown after 300 ms |

**No flash.** Until the server has answered, show no sign-in form, Google button, home content, name or role.

**Focus and announcement.** Title as in 3.6. Focus the `h1`. The status line is in the page from the start, so later text changes are announced politely.

**Slow network**

| After | Behaviour |
| --- | --- |
| 8 seconds (P) | Status line changes to "This is taking longer than usual." (P). Keep waiting |
| Until every request has ended | Keep waiting. The page has no cutoff of its own: each request ends by itself after 15 seconds, then the result below shows. A page cutoff could let a late answer sign someone in behind Sign in (0003) |

**Results.** Always replace the history entry, so Back does not return here. Remove Google's codes from the address as soon as they are read.

| Result | Behaviour |
| --- | --- |
| New email | Customer account is made. Go to My appointments |
| Existing verified account, active | Go to the role's home. Role and name do not change ([accounts](../handover/03-rules/accounts-and-security.md)) |
| Account switched off | No session stays. Sign in with "This account is inactive. Please contact an administrator." |
| Cancelled, failed, or opened directly while signed out | Sign in with error alert "Google sign-in could not be completed. Please try again." |
| Opened directly while signed in | Go to own home, no alert (AC-44) |
| Setting not `on` | Treat as opened directly |
| Request limit (429) | Sign in with the request limit alert from 2.2 |
| Network failure or service down (503) | Sign in with the network failure alert from 2.2 |
| Unexpected error (500) | Sign in with the unexpected error alert from 2.2, with its reference code |

For every row that ends on Sign in, discard the session that came from Google. It is never stored before the server accepts the person.

**Arriving on Sign in.** Pass the reason inside the app, not in the address. Show one alert at the top (tone Error, `role="alert"`, `tabindex="-1"`, "!" icon) and move focus to it instead of the `h1`. Email and password are empty; the Google button is ready. The next Tab goes to the Google button (or to Email if the setting is off). Like other notices, it shows once: gone after a reload, a new submit or a new Google press. Nothing retries by itself.

## 6. Flows

```
Sign up -> Check your email -> (email link) -> Confirm your email -> Role home
Sign in -> unverified -> Check your email
Sign in -> Forgot password -> (email link) -> Reset password -> Role home
(email link expired or used) -> Link not valid -> send again / request new link
Sign in or Sign up -> Continue with Google -> Google (choose account) -> /google-callback -> Role home, or Sign in with an alert
```

| Event | What the person sees |
| --- | --- |
| Sign out button | Button shows "Signing out..." (P). Clear the session in this browser even if the network fails. Go to Sign in. Back or a typed home address shows 401 (AC-23) |
| Sign out in one tab | Other tabs go to Sign in at once, or at the latest on their next action (AC-36) |
| 120 minutes idle | All tabs go to Sign in with the inactivity notice. No warning beforehand (AC-33, A2). |
| Activity | Click, key, touch, scroll or page change in any tab restarts the count (AC-34, AC-35) |
| Reopened after over 120 minutes | Sign in with the inactivity notice; no home content first (AC-37) |
| Account switched off | Next page change, reload or request: signed out, Sign in with the inactive notice (AC-38) |
| Password reset elsewhere | When the session cannot continue: Sign in with "Your session has ended. Please sign in again." (AC-31) |
| Role changed | Next action on the old page gives 403, with a way to the new home page |
| Network fails on a form | Alert from section 2.2. Values stay. The person presses the button again. Nothing retries by itself |
| Network fails while opening a home page | 503 page with "Try again". The person stays signed in |

## 7. Accessibility and responsive checks (AC-54)

| Check | Requirement |
| --- | --- |
| Width | No sideways scrolling at 360 px; layout must not break at 320 px or at 200% zoom |
| Keyboard | Every action reachable with Tab, Shift+Tab, Enter, Space and Escape. No trap |
| Labels | Every input has a visible `<label>`. Icon buttons have accessible names |
| Structure | One `h1` per screen. `<header>`, `<nav>`, `<main>` landmarks. `lang="en"` |
| Colour | Meaning is always in text or icon plus text |
| Phone keyboards | `type` values above give the right keyboard. The submit button stays reachable by scrolling |

## 8. Acceptance criteria to screens

| AC | Where |
| --- | --- |
| AC-5 | Sections 3.5, 5.2 variant C |
| AC-11, 16 | 5.1 |
| AC-12, 17, 21 | 5.2 |
| AC-13, 18 | 5.3 |
| AC-19, 20, 22 | 5.4 |
| AC-23, 33 to 38 | 6, 5.4 notices |
| AC-24 | 2.2, 4 |
| AC-25, 28 | 5.5 |
| AC-26, 27, 29 to 32 | 5.6 (AC-29 has no extra screen) |
| AC-39 to 41, 45 | 3.2, 3.5, 5.7 |
| AC-43 | 5.7, 5.8 (401) |
| AC-44 | 5.1, 5.4 |
| AC-51, 52 | 5.8 |
| AC-53, 54 | 3, 7 |
| AC-59 | 1 (no inline, self-hosted), 4 |

No screen of their own: AC-1 to 4, 6 to 10, 14, 15, 42, 46 to 50, 55 to 58, 60.

## 9. Conflicts and gaps found

| # | Gap | What this spec does | Who checks |
| --- | --- | --- | --- |
| 1 | AC-24 shows the limit message on reset; AC-28 wants the same message even at the email limit | Separates request limits from email limits (2.2) | Tech Lead: confirm the app can tell them apart |
| 2 | CAPTCHA is required for sign-up, sign-in and reset only. Resending probably needs it too (not checked) | Widget on "Send it again" | Tech Lead |
| 3 | If an email cannot be sent only for new addresses, showing that error reveals which emails have accounts (AC-16; section 6) | Send failures look like success. On `casa-test` a non-team sign-up may then silently send nothing | Tech Lead, Security |
| 4 | An email link may create a session by default, against R5 and AC-13. A reset link may give a session before the password is saved | No app access from either link | Tech Lead |
| 5 | A verified person, or an email scanner, can use up the link (section 9). "Request a new one" then sends nothing to a verified account | Adds "Already verified? Sign in." A confirm button would stop scanners but AC-13 says opening verifies | Tech Lead |
| 6 | R4 has no maximum password length; Supabase is believed to stop at 72 (not checked) | Message ready. Drop it if wrong | Tech Lead |
| 7 | No message in section 7 for reusing the old password at reset | Proposed one (5.6) | Tech Lead: does the service refuse it? |
| 8 | Requirements section 2 labels the role "Therapist" (A1); 0002 asks for a neutral label; voice and copy says public text says "therapist" | "Spa specialist" (P) | User |
| 9 | Handover uses "Log in" / "Log out"; requirements use "Sign in" / "Sign out" | Uses "Sign in" / "Sign out" | None |
| 10 | Old copy promises booking and visit history | Replaced with (P) text | None |
| 11 | A reference code made in the browser cannot be looked up in server records | Still shown, to meet AC-51 | Tech Lead: record it if possible |
| 12 | CAPTCHA widgets may need style or frame permissions under the strict policy | None | Tech Lead |
| 13 | The logo is a square JPG with wide white margins; no header version exists | Text name in the signed-in top bar | User or client |
| 14 | Solved: Google sign-in has its own [requirements](../requirements/google-sign-in.md), G-1 to G-15 | None | None |
| 15 | Google sign-in for an email whose account was never verified | The owner gets in and the old password stops working (G-9). Nothing extra on screen | User and Tech Lead: trial before the button is turned on |
| 16 | Google is believed to refuse sign-in inside some in-app browsers, such as Messenger's (not checked) | No special handling | Tech Lead: try it in trials |
| 17 | [Google's branding rules](https://developers.google.com/identity/branding-guidelines), read on 2026-12-23, give Google Sans as the button font. We use Nunito Sans | Fill, border and text colours follow the rules | PM: recheck before asking Google for brand verification |
