# Roles and access

Who can do what in the current app. Rebuild these permissions on the server side, not only by hiding buttons.

## Roles

| Role | Stored value | Home screen after login | Notes |
| --- | --- | --- | --- |
| Super admin | `super_admin` | Admin Today | The owner's protected account. Label "Owner". Exactly one exists. |
| Admin | `admin` | Admin Today | Label "Administrator". |
| Receptionist | `receptionist` | Reception Today | Front desk. |
| Therapist | `therapist` | Therapist Today | Read-only for appointments and payments. The current app stores this as `staff`; convert it when loading old data. |
| Customer | `customer` | My appointments | The only role that can self-register. |
| Guest customer | none (a record, not an account) | none | Name and optional phone. Created at the front desk. |

"Operational users" means every role except customer. Each account has exactly one role and an active/inactive flag.

## Gate rules

- Every signed-in screen needs an active account with a verified email.
- An inactive user is logged out on the next request and sent to login: "This account is inactive. Please contact an administrator."
- Opening another role's screen returns "403 forbidden".
- Records are deactivated, never deleted (therapists, services, add-ons, accounts, appointments, payments).

## Access matrix

Full = view, create and change. View = read only. A dash means no access.

| Area | Super admin | Admin | Receptionist | Therapist | Customer |
| --- | --- | --- | --- | --- | --- |
| Dashboard (Today) | Full | Full | Own version | Own version | - |
| Appointments: see | All | All | All | Own assigned only | Own only |
| Appointments: create | Yes | Yes | Yes | - | Own, online rules apply |
| Appointments: edit, reschedule, reassign | Yes | Yes | Yes | - | - |
| Appointments: cancel | Yes | Yes | Yes | - | Own, confirmed and not yet started |
| Appointments: finish service, mark no-show | Yes | Yes | Yes | - | - |
| Availability view on calendar | Yes, with edit shortcuts | Yes, with edit shortcuts | View | - | Open slots only |
| Customers: list and detail | All | All | All | All (view) | - |
| Customers: edit | Internal notes, birth month and day | Internal notes, birth month and day | Phone, address, contact preference, notes, birth month and day | - | Own profile, including birth month and day |
| Customers: block or unblock online booking | Yes | Yes | - (sees the "paused" badge) | - | - |
| Payments: see | All | All | All | Those they recorded or linked to their appointments | - |
| Payments: record and edit | Yes | Yes | Yes | - | - |
| Payments: export, CSV history import | Yes | Yes | - | - | - |
| Commissions | All, mark paid, export | All, mark paid, export | - | Own (view) | - |
| Gift vouchers: list, sell | Yes | Yes | Yes | - | - |
| Gift vouchers: void, settings | Yes | Yes | - | - | - |
| Memberships: list, issue, renew | Yes | Yes | Yes | - | Sees own active card |
| Memberships: cancel a card, edit tiers | Yes | Yes | - | - | - |
| Customer groups and rewards | Full | Full | - | - | Uses own reward |
| Services and add-ons | Full | Full | - | - | Chooses when booking |
| Therapists: create | Yes | - | - | - | - |
| Therapists: edit profile, services, dated exceptions | Yes | Yes | - | - | - |
| Roster (draft, publish) | Yes | Yes | - | View own published shifts | - |
| Lapsed customers list, "Give reward" | Yes | Yes | Yes | - | - |
| Operating hours | Yes | Yes | - | - | - |
| Attendance: show QR station | Yes | Yes | Yes | - | - |
| Attendance: view and correct records | Yes | Yes | - | - | - |
| Attendance: scan own time in/out | - | - | - | Yes | - |
| Feedback: see | All, manual review | All, manual review | - | For own appointments | Own, submit |
| Reports | Yes | Yes | - | - | - |
| Settings and website team page | Yes | Yes | - | - | - |
| Notifications | Yes | Yes | Yes | Own appointments only | - |
| My profile and password | Yes | Yes | Yes | Yes | Yes |
| Delete own account | - | - | - | - | Yes |
| User accounts and roles | Yes | - | - | - | - |
| System issues (error log) | Yes | - | - | - | - |

Receptionists can sell gift vouchers and issue and renew membership cards. They cannot void vouchers, cancel cards, or edit tiers and settings.

Birth month and day are optional, with no year. The customer enters them on My profile. An admin or receptionist can enter them on the customer record, only with the customer's agreement.

## Information that stays hidden

Enforce these where the data is read, not only on screen.

| Information | Hidden from |
| --- | --- |
| Appointment internal notes, customer record notes | Customers |
| Online-booking block reason, commission rate setting | Customers |
| Customer identity on anonymous feedback | Every role |
| Therapist and customer emails | The customer's therapist picker |

## Account administration rules

- Only the super admin creates accounts for staff and changes roles or active status.
- Assignable roles: admin, receptionist, therapist, customer. The super admin role cannot be assigned.
- Only one super admin can exist; the database must enforce this. It is decided by role alone. The owner's email is used once, during setup. (The current app also compares the email on every request.)
- The super admin account cannot be edited from the User accounts screen.
- The super admin can change a staff member's sign-in email. Customer emails cannot be changed here. If Google sign-in is offered, a Google-linked email cannot be changed: "A Google-linked email is managed by Google and cannot be changed here."
- Giving the therapist role creates a bookable therapist profile. Removing it retires that profile.
- Giving the customer role creates a customer record.
- Deactivating a therapist or removing the role is blocked while they have a future confirmed appointment. See [accounts and security](../03-rules/accounts-and-security.md).

## Notification recipients

A new online booking alerts every active super admin, admin and receptionist, plus the assigned therapist. See [notifications](../03-rules/notifications-and-live-updates.md).

## Decide before rebuilding

| Point | What the current app does | Question |
| --- | --- | --- |
| Therapist actions | Therapists cannot finish a service, mark no-show or record a payment. | ASK CLIENT whether this should stay. |
| Early no-show | Admin can mark no-show only after the start time. Receptionist has no such check. | Use the start-time rule for both unless the client says otherwise. |
| Therapist customer access | Therapists can view every customer record. | ASK CLIENT whether to limit to their own customers. |

Where to look: `08-reference-source/routes/web.php`, `08-reference-source/app/Models/User.php`.
