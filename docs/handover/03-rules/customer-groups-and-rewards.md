# Customer groups and rewards

How customers are sorted into five groups by fixed limits, and how a group gives a free add-on (a reward). Column names are those of the [data model](../04-data/data-model.md).

**Build the fixed limits.** The current app ranks customers against each other with scores from 1 to 5. That is harder to explain and works poorly with few customers. It is described once, in the OPTIONAL section near the end.

## What to build

| Feature | Tag | Reason |
| --- | --- | --- |
| Five customer groups with fixed limits, each with a free add-on | KEEP | The spa's thank-you to customers |
| Reward given when a visit is first paid | KEEP | Automatic, no staff work |
| Reward life: available, reserved, used, expired, dismissed | KEEP | Prevents double use |
| Edit the five groups: limits, reward, on or off | SIMPLIFY | One small form per group |
| Lapsed customers list with a "Give reward" button | SIMPLIFY | Replaces win-back rewards that almost never happened. **ASK CLIENT** |
| Suggested membership card per group | OPTIONAL | Only if cards stay |
| Add, delete or reorder groups | OPTIONAL | Five groups are enough |
| Ranking, scores, score labels, live preview | OPTIONAL | See the last section |

The owner has not confirmed the groups, limits or gifts. See [client questions](../01-business/client-questions.md).

## The three measures

Counted per customer from payments that are `paid`, linked to a `completed` appointment, with `paid_at` not in the future. The shared walk-in record used by the [history import](history-import.md) is left out.

| Measure | Value |
| --- | --- |
| Days since last visit | Full 24-hour periods since the latest `paid_at`, rounded down |
| Visits | Number of such payments |
| Total spent | Sum of their `net_amount` |

A "day" is 24 hours, not a calendar date. If the last payment was December 1, 3:00 PM, the value becomes 1 on December 2 at 3:00 PM.

A customer with no such payment is in no group. A refunded or voided payment stops counting at once.

## The rule

1. Take the active groups in order of `priority`, **lowest number first**. On a tie, the lowest id.
2. A group fits when **every limit that is not blank** holds. Limits are inclusive: lowest ≤ value ≤ highest. A blank limit is ignored.
3. The **first group that fits wins**. Later groups are not checked.
4. If none fits, the customer has no group. That is normal.

Groups are worked out when needed and never stored on the customer.

### Default groups

| Priority | Group | Days since last visit | Visits | Total spent | Free add-on | Suggested card |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | High-value customer | 90 or less | 3 or more | ₱5,000 or more | VIP Room | Platinum |
| 20 | Loyal customer | 60 or less | 4 or more | any | 30-Minute Back Massage | Gold |
| 30 | At-risk customer | 61 to 180 | 2 or more | any | Ventosa | none |
| 40 | Inactive customer | 181 or more | 1 or more | any | Hot Stone | none |
| 50 | New customer | 30 or less | exactly 1 | any | Hot Compress | none |

These numbers come from the current app's configuration, where they were kept but not used. **ASK CLIENT** to confirm each one. They are in the [seeds](../04-data/seeds/README.md).

### Editing a group (admin and super admin)

| Field | Rule |
| --- | --- |
| Name, description | Name required and unique, up to 255 characters. Description up to 1,000 |
| Lowest and highest days, visits, total spent | Whole days, whole visits, pesos. Blank = no limit. Lowest cannot be above highest |
| Reward | Optional. Must be an active add-on |
| On or off | A group that is off is skipped. Rewards already given stay valid |

- Changes affect new rewards only.
- Show each group as one sentence, for example: "Customers who came 4 times or more and visited in the last 60 days get a free 30-Minute Back Massage."
- If the winning group has no reward, the customer gets none. The app does not try the next group.
- Adding, deleting and moving groups is OPTIONAL. A group that has given a reward can never be deleted: "This rule has issued rewards, so it is kept for history. Deactivate it instead."

## Giving a reward at payment

Considered once: when a payment for a completed visit is saved as `paid` while its `first_paid_at` is still empty. See [payments and pricing](payments-and-pricing.md). The visit just paid is included in the counts. With the customer row locked:

1. If this payment, or an earlier payment for the same visit, already gave a reward, stop.
2. If the customer holds an available reward, or one reserved on a confirmed booking, stop. An expired reward does not block.
3. Work out the group. If there is none, or it has no reward, or that add-on is no longer active, stop.
4. Create the reward.

The reward stores the group and its name on that day, add-on, text ("Complimentary Ventosa add-on voucher"), expiry, the payment, and the three values at that moment, so the reason can be explained later.

- **Expiry:** now + 90 days by default. The admin picks 30, 60, 90 or 180 days, or never. A change affects new rewards only.
- A later refund or void does not take the reward back.
- At this moment the last visit is today, so only High-value, Loyal and New can be reached here. At-risk and Inactive customers are handled by the next section.

## Lapsed customers list

**Default until the owner decides. ASK CLIENT** whether staff should give win-back rewards like this, the app should do it by itself every day, or not at all.

| Point | Rule |
| --- | --- |
| Who can open it | Admin, super admin, receptionist |
| Who is on it | Customers whose group today has a **lowest** limit on days. With the default groups: At-risk and Inactive |
| Left out | Deleted customers, the shared walk-in record, and customers with an upcoming confirmed appointment |
| Columns | Name, phone, last visit date, days since, visits, total spent, group, gift, reward status |
| Order | Highest total spent first. Filter by group. 15 per page |

| Reward status | What staff see |
| --- | --- |
| No open reward, group has an active add-on | Button "Give reward", with a confirmation that names the customer and the gift |
| Holds an available or reserved reward | "Has a reward until March 22, 2027". No button |
| Group has no reward, or its add-on was retired | "No reward set for this group". No button |
| Guest customer without an account | "No account". No button, unless staff can choose a reward when booking. See [booking](booking-and-availability.md) |

When the button is pressed: lock the customer, check all of the above again, then create the reward for the group the customer is in **now**. It has the normal expiry, no payment, and stores who gave it.

The app sends nothing to the customer. Staff call or message them. The reward also shows on the customer's own rewards.

## Reward states

| State on screen | Stored `status` | Also true | Next |
| --- | --- | --- | --- |
| Available | `available` | `expires_at` is empty or in the future | Reserved, Expired or Dismissed |
| Expired | `available` | `expires_at` has passed | Final |
| Reserved | `applied` | Its appointment is `confirmed` | Used, or Available again |
| Used | `applied` | Its appointment is `completed` | Final |
| Dismissed | `dismissed` | | Final |

"Reserved", "Used" and "Expired" are never stored. They are worked out.

- To reserve, the reward must belong to the customer, be available and not expired, and its add-on must be active.
- The reward adds its minutes to the visit, costs ₱0.00, and cannot also be a paid add-on.
- One reward per booking. A customer holds at most one available or reserved reward.
- Expiry is checked when booking, not on the visit day. A reward reserved on its last day still counts for a later visit.
- Cancelling the booking or marking it no-show sets the status back to `available` with the **same** expiry. It may then be expired at once.
- Rewards work together with member benefits. With gift vouchers only if combining is on. See [memberships and gift vouchers](memberships-and-gift-vouchers.md).
- **Dismiss:** admin or super admin, any available reward, including one whose add-on was retired. Otherwise: "Only an available customer reward can be dismissed."

## Suggested cards (OPTIONAL)

The admin sees customers whose group suggests an active card tier **higher** than the card they hold, or who hold none. Highest tier first, then highest total spent. Nothing is issued automatically.

## What the current app gets wrong

1. At-risk and Inactive rewards almost never happen, because a reward is considered only when the customer pays. The lapsed customers list fixes this.
2. A group can give an add-on that was retired. The customer cannot use it, the admin cannot dismiss it, and it blocks new rewards. The active check in step 3 and the wider dismiss rule fix this.

Where to look: `08-reference-source/app/Services/RfmPromotionGenerator.php`, `08-reference-source/app/Services/RfmAddonVoucher.php`, `08-reference-source/app/Models/PromotionSuggestion.php`, `08-reference-source/config/casa.php`.

## Test cases

Default groups and limits.

### Which group

| # | Days | Visits | Total spent | Group |
| --- | --- | --- | --- | --- |
| 1 | 2 | 8 | ₱9,000 | High-value |
| 2 | 5 | 6 | ₱4,200 | Loyal |
| 3 | 12 | 3 | ₱2,100 | none |
| 4 | 40 | 5 | ₱3,900 | Loyal |
| 5 | 75 | 1 | ₱499 | none |
| 6 | 120 | 2 | ₱1,300 | At-risk |
| 7 | 8 | 1 | ₱749 | New |
| 8 | 200 | 1 | ₱499 | Inactive |
| 9 | 20 | 2 | ₱1,100 | none |
| 10 | 10 | 3 | ₱5,000.00 | High-value |
| 11 | 10 | 3 | ₱4,999.99 | none |

### Edges

Each cell is the group on that exact day count.

| # | Customer | 30 | 31 | 60 | 61 | 90 | 91 | 180 | 181 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 12 | 4 visits, ₱3,000 | Loyal | Loyal | Loyal | At-risk | At-risk | At-risk | At-risk | Inactive |
| 13 | 3 visits, ₱5,000 | High-value | High-value | High-value | High-value | High-value | At-risk | At-risk | Inactive |
| 14 | 5 visits, ₱6,000 | High-value | High-value | High-value | High-value | High-value | At-risk | At-risk | Inactive |
| 15 | 1 visit, ₱499 | New | none | none | none | none | none | none | Inactive |
| 16 | 2 visits, ₱1,000 | none | none | none | At-risk | At-risk | At-risk | At-risk | Inactive |

| # | Given | When | Then |
| --- | --- | --- | --- |
| 17 | 4 visits, ₱3,000, last paid December 1, 2026, 3:00 PM | Checked January 31, 2027, 2:59 PM | 60 days, Loyal |
| 18 | Same | Checked January 31, 2027, 3:00 PM | 61 days, At-risk |
| 19 | Customer in case 13 at 61 days fits High-value and At-risk | Group is worked out | High-value, because 10 comes before 30 |
| 20 | High-value is switched off, customer of case 1 | Group is worked out | Loyal |
| 21 | 2 paid visits; the latest is refunded | Group is worked out | 1 visit, days counted from the older one |

### Rewards

| # | Given | When | Then |
| --- | --- | --- | --- |
| 22 | First visit ever, GAIA TOUCH | Finished as `paid` | One Hot Compress reward, expires in 90 days |
| 23 | Same payment | Edited, or set to `unpaid` and back to `paid` | Still one reward |
| 24 | First visit finished as `unpaid` | Changed to `paid` later | Reward is considered then |
| 25 | Second visit ever, 10 days after the first | Paid | No group, no reward |
| 26 | Customer holds an available reward | Pays for another visit | No new reward |
| 27 | Customer's only reward expired yesterday. This is the 4th visit, ₱3,000 in total | Pays | 30-Minute Back Massage reward |
| 28 | Reward reserved on a confirmed booking | Customer cancels | Available again, same expiry |
| 29 | Reward expires 5:00 PM today | Customer books with it at 4:00 PM for next week | Accepted, stays valid for that visit |
| 30 | Case 29 | Cancelled tomorrow | Shown as Expired |
| 31 | Two tabs, same reward, different times | Both submitted | One booking gets it. The other is refused |
| 32 | Validity set to "never" | Reward given | No expiry date |
| 33 | Loyal has no reward set. This is the 4th visit, ₱3,000 in total | Pays | No reward |
| 34 | Hot Compress is retired | New customer pays | No reward |
| 35 | Reward is reserved | Admin dismisses it | Refused |

### Lapsed customers

| # | Given | When | Then |
| --- | --- | --- | --- |
| 36 | Ana: 2 visits, 75 days ago, has an account | List opens | Ana is listed as At-risk, gift Ventosa |
| 37 | Ana has a confirmed appointment tomorrow | List opens | Not listed |
| 38 | Case 36 | Receptionist presses "Give reward" | Available Ventosa reward, 90 days, no payment, stores who gave it |
| 39 | Case 38 | List opens again | "Has a reward until", no button |
| 40 | Two receptionists press the button at once | Both requests run | One reward |
| 41 | Case 38, Ana books with the reward, the visit is finished and paid | Reward check runs | The Ventosa reward is Used. 3 visits, 0 days: no group unless ₱5,000 was reached |
| 42 | Therapist or customer | Opens the list | Refused, no access |

## OPTIONAL: ranking customers by scores

This is how the current app forms the groups. Do not build it unless the owner asks. It can replace "The rule" above. Everything about rewards stays the same.

| | Fixed limits | Ranking |
| --- | --- | --- |
| Explain to the owner | "4 visits or more in the last 60 days" | "Top two-fifths of customers" |
| One customer affects another | No | Yes |
| Works with 5 customers | Yes | Poorly. With 2 customers, one gets the best scores and the other the worst |
| Needs review as the spa grows | Yes, once or twice a year | No |

### Scores

Each measure becomes a score from 1 (lowest) to 5 (highest): R for last visit, F for visits, M for total spent.

```
N      = number of customers with at least one counted payment
worse  = number of customers strictly worse on this measure
score  = 3                                        if N = 1
score  = min(5, 1 + floor(5 × worse / (N − 1)))   otherwise
```

- Worse in R means **more** days. Worse in F and M means a **lower** number.
- Customers with the same value get the same, lower score. If all are equal, all score 1.
- **New-customer override:** exactly 1 visit, 30 days ago or less, always gives R = 5 and F = 1. M is still ranked. It applies even when N = 1.

### Score ranges of the default groups

| Group | R | F | M |
| --- | --- | --- | --- |
| High-value | 4–5 | 4–5 | 4–5 |
| Loyal | 3–5 | 4–5 | any |
| At-risk | 1–2 | 3–5 | any |
| Inactive | 1 | any | any |
| New | 5 | 1 | any |

The same first-match rule applies.

### Labels, preview and templates

| Score | Last visit | How often | Total spent |
| --- | --- | --- | --- |
| 1 | Very long ago | Rarely | Lowest |
| 2 | Long ago | Occasionally | Low |
| 3 | A while ago | Regularly | Average |
| 4 | Recent | Often | High |
| 5 | Very recent | Very often | Top spenders |

- Beside each level the admin sees today's real values, such as "4 days – 12 days" or "₱8,000 – ₱15,500.50".
- A group reads as a sentence: "Customers who last visited recently or very recently, come often or very often and spend a lot or the most get a free VIP Room and are recommended the Platinum card."
- **Preview** while editing shows two counts, never names. *Fits*: customers inside the ranges. *Would join*: fits, minus those already taken by an active group above. Zero if the group is off. A new group counts as last.
- **Templates** for a new group: Reward loyal regulars (R 3–5, F 4–5), Win back lost customers (R 1–2, F 3–5), Welcome new customers (R 4–5, F 1).
- Suggested cards are sorted by tier, then by R + F + M.

Where to look: `08-reference-source/app/Services/RfmScorer.php`, `08-reference-source/app/Services/RfmRuleEngine.php`, `08-reference-source/app/Services/RfmVocabulary.php`, `08-reference-source/tests/Unit/RfmScorerTest.php`.

### Test cases for ranking only

Ten customers, N = 10.

| Customer | Days | Visits | Spent | R/F/M | Group |
| --- | --- | --- | --- | --- | --- |
| C1 | 2 | 8 | ₱9,000 | 5/5/5 | High-value |
| C2 | 5 | 6 | ₱4,200 | 5/5/5 | High-value |
| C3 | 12 | 3 | ₱2,100 | 4/3/3 | none |
| C4 | 40 | 5 | ₱3,900 | 3/4/4 | Loyal |
| C5 | 75 | 1 | ₱499 | 2/1/1 | none |
| C6 | 120 | 2 | ₱1,300 | 1/2/2 | Inactive |
| C7 | 8 | 1 | ₱749 | 5/1/2 (override) | New |
| C8 | 200 | 1 | ₱499 | 1/1/1 | Inactive |
| C9 | 20 | 4 | ₱2,600 | 3/4/4 | Loyal |
| C10 | 60 | 3 | ₱1,800 | 2/3/3 | At-risk |

C4, last visit: 4 customers waited longer than 40 days (60, 75, 120 and 200). `1 + floor(5 × 4 / 9) = 3`.

| Given | Then |
| --- | --- |
| Ten customers with 10 different values | Scores 1,1,2,2,3,3,4,4,5,5 from worst to best |
| Six at 120 days, 1 visit, ₱500; one at 2 days, 4 visits, ₱4,000 | The six are 1/1/1. The other is 5/5/5 |
| One customer only, 2 visits | 3/3/3, no group |
| One customer only, 1 visit today | 5/1/3, New |
| Two customers: 31 days and 1 visit; 2 days, 3 visits, more spent | The first is 1/1/1 (no override), Inactive |
| Two customers, 5/5/5 and 1/1/1; a new group with no ranges | Preview: fits 2, would join 0 |
