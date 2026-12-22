# User journeys

End-to-end flows the new app must support. Use them as walkthrough tests with made-up data.

## 1. Guest to first booking

1. A visitor reads the homepage and presses **Book an appointment**.
2. They sign up (name, email, optional phone, password) and verify the email.
3. They land on **My appointments** and press **Book appointment**.
4. Step 1: choose a service (for example GAIA TOUCH), optional add-ons, optional therapist preference, optional reward. The total updates.
5. Step 2: choose an open date and a start time on a half hour, at least 30 minutes ahead. The whole visit must end by closing.
6. Step 3: review, add notes, **Confirm booking**.
7. The system reserves an eligible therapist and shows **Booking confirmed** with the booking number. If the preferred therapist was no longer free, a notice says who was booked instead.
8. Staff and the therapist get a notification.

Check: if the slot was taken meanwhile, the customer sees an error and picks again. Rules: [booking](../03-rules/booking-and-availability.md).

## 2. Reception walk-in or phone booking

1. Receptionist opens Appointments and presses **Add appointment**.
2. Types the name. Picks an existing customer, or continues with a new guest (name, optional phone).
3. Chooses service, add-ons, date, start time and therapist.
4. Saves. The booking is confirmed at once. Online booking limits do not apply.

For a visit starting now, pick the next future half hour; past start times are refused.

## 3. Reschedule, cancel, no-show

| Who | Flow |
| --- | --- |
| Customer | Opens a future confirmed visit and cancels. They cannot reschedule; they cancel and book again |
| Staff | Edits date, time, service or therapist. Cancels with an optional reason. Marks no-show (admin: only after start) |

Two no-shows in 90 days pause that customer's online booking.

## 4. Finish and pay

1. The visit's start time arrives.
2. Admin or receptionist presses **Finish**.
3. They check the calculated amount (service and add-ons, less member discounts, referral credit and reward; gift voucher if given).
4. They set status unpaid or paid, and for money received, the method and the date and time (default now, never future).
5. Confirm. In one action: appointment becomes completed, payment is recorded, therapist commission is created if fully paid, and a reward may be issued.
6. A read-only completion summary opens.

An unpaid visit can be marked paid later by editing the payment. Discounts, voucher and reward are considered only the first time a payment becomes paid. Rules: [payments](../03-rules/payments-and-pricing.md), [commissions](../03-rules/commissions.md).

## 5. Feedback

1. The customer signs in after a completed visit and sees a prompt, or opens **My feedback**.
2. Gives 1-5 stars, an optional comment, optional anonymity.
3. The review is labelled positive, neutral or negative.
4. Admin reads it and may correct the label and topics. The therapist sees reviews of their own visits.

## 6. Reward earned and used

1. A customer completes a paid visit and falls into a reward group.
2. The system issues one free add-on voucher (valid 90 days by default). Only one can be open at a time.
3. At the next booking the customer picks it; it is reserved against that appointment.
4. It is marked used when the visit is completed, and released if the booking is cancelled or missed.

Rules: [rewards](../03-rules/customer-groups-and-rewards.md).

## 7. Membership and gift voucher

1. Reception issues a card to a customer with a tier; an optional referrer earns a credit, as does the new member, when the tier sets one.
2. Discounts apply automatically when payments are recorded.
3. Reception sells a gift voucher (value, code, expiry, purchaser, how it was paid).
4. The holder redeems it once, by code, when a payment is first recorded as paid. It cannot be combined with a customer reward.

Rules: [memberships and vouchers](../03-rules/memberships-and-gift-vouchers.md).

## 8. Roster publishing

The weekly roster is the only base source of working hours. No published roster means nobody can be booked.

1. During setup, admin opens **Therapist schedules**, picks the current week (Sunday to Saturday), starts a draft, adds everyone's shifts and publishes. This is the first roster.
2. A published week repeats every following week until a later week is published.
3. To change a week, admin picks it and **Start editing this week**.
4. Adds, edits or removes shifts, or copies last week's roster.
5. Reviews publication. Confirmed bookings left without cover block it.
6. Publishes. Booking availability now follows the published week, and therapists see their own shifts.
7. One-off absences or extra hours are added as dated exceptions.

Rules: [rosters](../03-rules/rosters-and-operating-hours.md).

## 9. Commission payout

1. Admin opens Commissions, filters by therapist and earned date.
2. Pays the therapist outside the app.
3. Selects each pending row and records the payout date and a note.
4. The row becomes paid and cannot change. A later payment correction adds a signed adjustment row.
5. The therapist sees pending, paid and net totals.

## 10. Attendance scan

1. The front desk opens the QR station on a shared screen.
2. The therapist opens **My attendance** on their phone. The page must load in full, not as an in-app page change, so the browser allows the camera.
3. The phone sends the scanned code to the server, which checks that the code is genuine and current before recording.
4. The first valid scan of the day records time in; the next, on a later code, records time out.
5. If a scan is missed, admin records a correction with a reason.

Rules: [attendance](../03-rules/attendance.md).

## 11. Closing a day

The app has no "close the day" button. This is the routine its screens support.

1. Check the admin queue: every past confirmed visit is either finished, cancelled or marked no-show.
2. Check Payments for today: unpaid entries are intended.
3. Check attendance for open records (no time out) and correct them.
4. Check new feedback.
5. Export payments if the owner wants a copy.

ASK CLIENT whether they want a daily cash summary or a formal day-end step.

## 12. Planned closure

1. Admin opens Operating hours and adds a closure or special hours with a reason.
2. If bookings fall outside the new hours, the app lists them and refuses.
3. Staff move or cancel those visits and add the change again.
4. Booking calendars show the date as closed.
