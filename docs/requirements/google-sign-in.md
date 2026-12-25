# Google sign-in

- **Status:** Approved by the user on 2026-12-23. The app side is built and tested with stand-ins. Nothing has been tried with real Google or `casa-test`, and the button is off.
- **Date:** 2026-12-23
- **Phase:** addition to [Foundation and sign-in](foundation-and-sign-in.md).

## Sources

| Key | File or origin |
| --- | --- |
| REQ | The plan for this feature, approved by the user |
| SEC | [Accounts and security](../handover/03-rules/accounts-and-security.md), "Google sign-in". "SEC t33" means its test case 33 |
| FND | [Foundation and sign-in](foundation-and-sign-in.md) |
| **A** | Assumption. Not from any source. Please confirm |

## 1. Purpose

Customers can register without filling in the form or opening a confirmation email. (REQ)

## 2. Users

| Who | What they get | Source |
| --- | --- | --- |
| New customer | An account made from their Google sign-in | REQ |
| Person with an account, staff included | Sign-in to that account with the same email | REQ, SEC |

## 3. Business rules

| ID | Rule | Source |
| --- | --- | --- |
| R1 | A new Google email makes a customer account with the Google name. No password, no confirmation email, phone empty | REQ, SEC |
| R2 | An email that matches a verified account signs in to that account. Role and name do not change. The name comes from Google only when the account is created | REQ, SEC |
| R3 | An email registered earlier but never verified: the real owner gets in and the earlier password stops working | REQ, SEC |
| R4 | R3 must be proven on `casa-test` with a real Google account **before the button is turned on** | REQ, SEC |
| R5 | A switched-off account is refused with "This account is inactive. Please contact an administrator." No session is kept | REQ, SEC |
| R6 | Cancelled, failed, or a return page opened directly: back to Sign in with "Google sign-in could not be completed. Please try again." | REQ, SEC |
| R7 | The button says "Continue with Google". It sits above the form on Sign in and Sign up, with "or" between | REQ |
| R8 | The button is hidden unless `VITE_GOOGLE_SIGN_IN` is exactly `on` | REQ |
| R9 | Google always asks which account to use. This stops the wrong account being picked by itself. It does **not** ask for a password: on a shared computer, someone still signed in to Google can be picked by the next person | REQ |
| R10 | The 120-minute inactivity sign-out applies to Google sessions too | REQ, FND |
| R11 | A person who only used Google can set a password with "Forgot password?" | REQ, SEC |

## 4. Acceptance criteria

**Auto** = an automated test passes, using stand-ins for Google and Supabase. **Manual** = a person checks it on `casa-test` with a real Google account. A stand-in does not prove what the real services do.

| ID | Criterion | Check | Source |
| --- | --- | --- | --- |
| G-1 | With `VITE_GOOGLE_SIGN_IN` set to `on`, Sign in and Sign up show "Continue with Google" above the form, with "or" between | Auto | REQ |
| G-2 | With the setting missing, empty, or any other value (such as `ON`, `true` or `off`), neither page shows the button or "or" | Auto | REQ |
| G-3 | Pressing the button starts Google sign-in with a request to choose an account and with this app's `/google-callback` as the return address | Auto | REQ, A |
| G-4 | In a browser already signed in to one Google account, pressing the button still shows Google's account chooser | Manual | REQ |
| G-5 | A new Google email ends on My appointments, with role customer, one customer record, the Google name, an empty phone and no password. No confirmation email arrives | Manual | REQ, SEC |
| G-6 | A verified customer who signs in with Google using the same email reaches the same account. No second profile or customer record is made | Manual | REQ, SEC |
| G-7 | A verified staff account that signs in with Google reaches its own role's home page. Role does not change and no customer record is added | Manual | REQ, SEC |
| G-8 | A person whose name in the app differs from their Google name signs in with Google twice. The app name does not change | Manual | REQ, SEC t34 |
| G-9 | Someone signs up with an email and never verifies it. The email's real owner then signs in with Google and gets in. The earlier password is refused afterwards | Manual | REQ, SEC t33 |
| G-10 | A switched-off account that signs in with Google sees the inactive message. Reloading and typing a home address show no signed-in content | Auto | REQ, SEC, FND |
| G-11 | A return with a cancel or error from Google goes to Sign in with "Google sign-in could not be completed. Please try again." No session is made and no technical text shows | Auto | REQ, SEC |
| G-12 | Opening `/google-callback` directly, while signed out, goes to Sign in with the G-11 message | Auto | REQ |
| G-13 | On the real Google screen, pressing cancel ends on Sign in with the G-11 message | Manual | REQ |
| G-14 | A Google session is signed out after 120 minutes without activity, with the same message as a password session. Tests may fake the clock | Auto | REQ, FND |
| G-15 | A person who only used Google can use "Forgot password?" to set a password, then sign in with it. Google sign-in still works | Manual | REQ, SEC |

G-9 must pass before `VITE_GOOGLE_SIGN_IN` is set to `on` for anyone but the testers. If it fails, the button stays off and the result goes to the user. (REQ)

G-15 can only be checked once the Reset password screen exists (not part of this slice) and a reset email can reach the tester (FND, section 6). Until then, mark it "not yet testable", not pass.

For G-9, the unverified sign-up needs an email that `casa-test` can send to, or the sign-up may fail (FND, section 6, not tried).

## 5. Edge cases

| Case | Expected | Source |
| --- | --- | --- |
| Return address opened again with a used code | No new session. If signed out, the G-11 message | A |
| Verifier missing, or the return opens in another browser | No session. The G-11 message | A |
| Back button after signing in | Does not sign in again or show an error that ends the session | A |
| Back button from Google's screen, without choosing | The app page is usable and the button can be pressed again | A |
| Network or Supabase down | No session and no blank screen. The G-11 message, or the 503 text if the app cannot start the sign-in | A, FND |
| Try limit reached | "Too many requests were sent." or the G-11 message. No technical text | A, FND |
| Signed-in person opens `/google-callback` | Goes to their home page | A, FND |
| Unverified sign-up, then the real owner uses Google | Owner gets in (R3). The name and phone the stranger typed may stay on the profile until My profile exists. Known and accepted leftover | REQ |

## 6. Out of scope

| Item | Note | Source |
| --- | --- | --- |
| Reset password and Confirm your email screens | Not part of this slice | REQ |
| My profile | A person cannot fix a wrong name or phone yet | REQ, FND |
| Privacy notice | Not written here. **Still needed before real customers** | REQ, FND |
| Google brand verification | Until then Google's consent screen shows the `supabase.co` address. It needs a homepage and privacy page on an owned domain | REQ |
| Set a first password after a Google re-check | A reset link does the same | SEC |
| Account deletion that re-checks with Google | With the deletion feature | SEC |
| Deployment and production setup | Every deploy needs the user's approval | FND |

## 7. Dependencies on the user

| # | Needed | Source |
| --- | --- | --- |
| U1 | A Google Cloud OAuth client, owned by a Google account the spa will keep | REQ |
| U2 | Google turned on as a sign-in provider in the `casa-test` Supabase settings, with the client's ID and secret. Never paste the secret into chat or Git | REQ, FND |
| U3 | Allowed return addresses in `casa-test`: `http://localhost:5173/google-callback` and `http://localhost:4173/google-callback` | REQ |
| U4 | Real Google test accounts for the Manual checks, including one whose email has an unverified sign-up (G-9) | REQ, A |

## 8. Questions answered

The user decided both on 2026-12-23. The app enforces neither, so the spa must tell its staff.

| # | Question | Answer |
| --- | --- | --- |
| Q1 | How is Google used on shared spa computers? | Only in a private window, closed after each use |
| Q2 | May the owner and staff sign in with Google? | Yes, if their Google account has 2-Step Verification on. The spa checks this |
