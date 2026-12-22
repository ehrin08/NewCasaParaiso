# Glossary

One meaning per word, used in every document in this package.

| Term | Meaning |
| --- | --- |
| Spa / the client | Casa Paraiso Body and Wellness Spa, Barangay Cuta East, Santa Teresita, Batangas, Philippines |
| Current app | The existing system being replaced. Its code is in `08-reference-source/`, for lookup only |
| New app | What you are building from this package |
| Customer | A person who books or receives a treatment. May have an account, or be a guest record made by staff |
| Guest customer | A customer record with a name and optional phone but no account |
| Therapist | A staff member who gives treatments. Role name `therapist` in the new app, `staff` in the current app |
| Receptionist | Front-desk user: appointments, customer contact details, payments, issuing cards and selling gift vouchers |
| Admin | Manages everything except user accounts and roles |
| Super admin | The owner's protected account. Everything an admin can do, plus user accounts and system issues |
| Operational users | Admin, super admin, receptionist and therapist: everyone who is not a customer |
| Service | A bookable treatment with a price and duration (for example GAIA TOUCH) |
| Add-on | An optional extra on a booking. It has a price and may add time |
| Appointment | A booked visit. Status: `confirmed`, `completed`, `cancelled`, `no_show` |
| Reservation | The time a confirmed appointment holds for one therapist, from start to end |
| Payment (transaction) | A record that money was received or is owed. The app records payments; it never charges anyone |
| Gross amount | The amount before member benefits and vouchers |
| Amount due | Net amount minus the gift voucher. What the customer still pays |
| Net amount | The amount after member benefits and referral credit, but **before** a gift voucher is used. This is the spa's service revenue, and commission is worked out on it |
| Commission | The therapist's share of a paid visit |
| Operating hours | When the spa is open on a date, after closures and special hours are applied |
| Roster | The published weekly shifts of all therapists. A draft roster changes nothing until published |
| Schedule exception | A one-date change to one therapist's availability |
| Reward (RFM voucher) | A free add-on given automatically to a customer in a customer group |
| Customer group (segment) | A rule that sorts customers by last visit, number of visits and total spent. The new app uses fixed limits, such as "4 visits or more in the last 60 days" |
| Membership | A Gold or Platinum card with discounts and perks |
| Gift voucher | A prepaid voucher with a peso value, bought by one person and redeemed once |
| Manila time | Asia/Manila, UTC+8, no daylight saving. Every business date and time uses it |

**Reward and gift voucher are different things.** A reward is free and gives an add-on. A gift voucher is sold and has a peso value.

## Technical words

| Term | Meaning |
| --- | --- |
| Worker | The small server program that runs on Cloudflare |
| Database function | A routine stored in the database that does several steps as one save |
| RPC | Calling a database function from the app |
| Row-level security (RLS) | A database setting that decides who may read or change each row. With it on and no rules written, nobody can |
| Exposed schema | A group of tables or functions that the internet-facing API can reach |
| Secret key | A server-only password that skips all access rules. Never put it in the browser |
| Migration | A numbered file that changes the database structure |
| Seed | Starting data loaded into an empty database |
| Egress | Data sent out by a provider. Free plans limit it |
| Subrequest | A call the Worker makes to another service while answering one request |
| Cron job | A task that runs on a timetable |
| RFM | Recency, frequency, monetary: last visit, number of visits, total spent |

## Tags used in the specs

- **KEEP**: part of the app. Build it in the phase shown in [00-START-HERE.md](00-START-HERE.md).
- **SIMPLIFY**: the same, but a smaller version.
- **OPTIONAL**: leave out until someone asks for it.
- **ASK CLIENT**: not known. Do not guess.
