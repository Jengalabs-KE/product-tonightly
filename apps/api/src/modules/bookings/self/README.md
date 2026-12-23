# bookings/self (G4)

The organiser books the table themselves and records it here. Plan/12 section 3 ("The hand-off capture"), section 2.4 (approvals) and plan/13 section 3.1 steps 7 and 8.

## What it does

| Route | Who | What happens |
| --- | --- | --- |
| `POST /plans/:planId/bookings/self` | Organiser | Records a booking made by call, message or walk-in. Said yes (or walk-in): the plan is `booked`. Not yet: the booking is `handed_off`, the plan is `booking`, and the K12 checks ("Did they say yes?") are set. An agent attempt on the go is withdrawn first. |
| `POST /plans/:planId/bookings/:bookingId/answer` | Organiser | "Did they say yes?" Yes: confirmed, "Confirmed by you". No: declined, the plan goes back to choosing (`locked`, no live booking; T9b). Another time: accepting confirms at that time. |
| `POST /plans/:planId/bookings/:bookingId/approve` | Organiser | Their OK for a booking outside the standing approval. |
| `POST /plans/:planId/bookings/:bookingId/cancel` | Organiser | Cancels a self booking and returns the text for the organiser to send. Plansy sends nothing. |
| `POST /plans/:planId/bookings/:bookingId/check-in` | A member who is In, from 60 minutes before the table time to 4 hours after it, not on a closed plan | Marks the table arrived, once. A second check-in is refused. The plan becomes `happened` (T11). Refused: not In (403 `forbidden`), outside the time window (409 `conflict`), a closed plan (409 `plan_closed`), already checked in (409 `conflict`). |
| `POST /plans/:planId/bookings/:bookingId/name-told` | Organiser | After a change of organiser: the new one says the venue has been told the new name. Sends nothing (`../handoff.ts`, pf25). |
| `GET /plans/:planId/bookings` | Any approved member | The latest booking and the plan's booking log. |
| `GET`, `PUT`, `DELETE /plans/:planId/standing-approval` | Read: members. Set and Stop: organiser | Limits for group size, spend a head and the table's time window (`modules/approvals/standing.ts`). |
| `POST /plans/:planId/desk-requests` | Organiser | A hold or change request for the desk, with the time asked and an alarm 15 minutes later. Sends nothing; no agent acts. |
| `GET /desk/requests` | Staff: ops, founder | The desk queue, soonest alarm first. |

Web guests, members who are not the organiser (the co-organiser included) and people outside the plan are refused on every write: 403 `guest_not_allowed`, 403 `forbidden`, 404 `not_found`.

## Rules kept in code and in the database

- **The booking log** is B08's `booking_events` (append-only, hash-chained). Every change goes through `changeBooking` (or the insert in `recordSelfBooking`), which writes exactly one log row in the same transaction. The row holds IDs, states and a `what` word, never message text.
- **Standing approvals**: inside every limit a booking goes through without another tap; outside any limit the booking waits (`draft` or `counter_offered`, `approvalNeeded.reasons`) for the organiser's OK. With none set, the organiser's own tap is the approval. A spend a head nobody knows, or in another currency, counts as outside (`spend_unknown`). The database lets only the organiser set limits, one live per plan, and only Stop after that.
- **Check-in** is kept once: the database refuses to move or clear `arrived_at`. Only a member who is In may tap it, only from 60 minutes before the table time (the confirmed time, else the requested time) to 4 hours after it, and never on a cancelled, expired or happened plan.
- **The desk queue** (`booking_desk_requests`) takes its asked time and alarm from the database clock, one open request of each kind per plan, and only the handling can change later (G8's console).

## Files

- `contract.ts`: re-exports `packages/contracts/src/bookings.ts` by path.
- `binder.ts`: mounts the table with B09's rules (a copy of `lib/http.ts`, like Takes).
- `access.ts`: organiser and member checks.
- `routes.ts`: the self routes. `desk.ts`: the desk route. `index.ts`: `mountSelfBookings`.
- `../../approvals/standing.ts`: the limits, their gate and their routes. `../../approvals/gate.ts`: also `useStandingApproval` and `stopStandingApprovals` for G2's hold approvals (for G8).

## Hand-over to the integrator

Done: `src/app.ts` mounts the table (`mountSelfBookings`, `extraRouteTables.selfBookings`) and the tests use the app as it is. No screen calls these routes yet. The `booking_selfcheck` timer (K12) is handled by the worker (`selfCheck` in `modules/plans/timers.ts`): while the booking is unanswered it sends the organiser "Did <place> say yes?" and changes nothing.

Later: export `./bookings` from `packages/contracts/src/index.ts`, spread `selfBookingRoutes` into `routes`, move the handlers into `allHandlers` and delete `binder.ts` and `contract.ts`.

## Depends on

G2's migrations (`20261204130000_g2_01_group_loop.sql`, `20261204130100_g2_02_holds_approvals.sql`, on main): the `handed_off` state, the `walk_in` confirmation, the `booking_selfcheck` timer, `plans.co_organiser_id` and `private.use_standing_approval`. G2 is merged.
