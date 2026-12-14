Status: finished. One review round (Opus): 2 majors fixed, 0 blockers; minors listed below.
Tilly now recommends places it can book and prepares the request; nothing goes until the organiser taps Send request.
The booking agent then asks the venue on WhatsApp, reads the reply and moves the booking: confirmed, other time, full, asks a question, unsure, silent.
Today it books demo venues only: made-up places named "… (demo)" whose answers come from a script. No real venue, no real message, no model key.
The organiser sees a live status (asked, seen, answered, booked) and can take another time, keep waiting, withdraw or cancel, each with its own tap.
New migration `20261214100000` (demo venues list, agent state on bookings, booking timers); the phone uses the live route only with EXPO_PUBLIC_TILLY_BOOKING=1.
Feedback covered: F9 (Tilly useful, recommends and books), F14 (agent books, live status), F24 (Tilly as booking assistant).

# pb5: Tilly recommends and books, on demo venues

Branch: `oracle/sob-pb5`, cut from main. Not merged.

## What was built

**Agent (services/agents/src/booking/)**

- `executor.ts`: runs the existing booking state machine (`state-machine.ts`) for one event, then its follow-ups, and does its actions through ports (send, timers, log). The send guard (`guardSend`) runs before every message; a refused send is logged and the booking stops.
- `read-reply.ts`: turns a venue's reply into a machine event (yes, unsure yes, no, other time, deposit, needs info, STOP, unclear). Rules first; the recorded reader for the rest.
- `demo-venues.ts`: six scripts a demo venue can play: `confirms`, `counter`, `full`, `asks_name`, `unsure`, `silent`. Each gives the venue's words at the right step, and fake "delivered" and "read" receipts.
- `status.ts`: the live status the organiser sees: headline, detail, four steps, the other time, the buttons allowed now.
- `assistant.ts`: Tilly's booking assistant. From the Ask's words and the bookable places it picks up to three, and drafts the request (party size, time, window) or says what is missing. It never sends.
- `demo-run.ts`: an in-memory harness that plays a whole booking with a demo script, for tests.

**Database (migration `20261214100000_pb5_demo_booking_agent.sql`)**

- `public.demo_venues`: which places the agent may book, and which script each plays. API only (RLS on, no grants). A place must be named "… (demo)" to be added.
- `bookings.agent_memory` and `bookings.demo`. A trigger keeps the agent on demo bookings only: agent memory needs a demo booking on the WhatsApp route, a demo booking needs a demo venue when it is created or moved, and a booking cannot be un-demoed.
- A trigger wipes the table name and notes from agent memory when they are cleared on the booking.
- `job_timers.payload` and two new kinds: `booking_agent` (the machine's timers) and `demo_venue_delivery` (the venue's scripted receipts and replies).

**API (apps/api/src/modules/bookings/agent/)**

Routes in `packages/contracts/src/tilly-bookings.ts`, mounted with one line in `app.ts`:

| Route | Who |
| --- | --- |
| `GET /tilly/booking/places` | any signed-in member |
| `POST /tilly/booking/suggest` | any signed-in member |
| `GET /plans/:planId/tilly-booking` | plan members (buttons and tap details for the organiser only) |
| `POST /plans/:planId/tilly-booking` (draft) | organiser |
| `POST …/:bookingId/send` | organiser, with a `booking_send` tap |
| `POST …/:bookingId/counter` | organiser; taking the time needs a `counter_accept` tap |
| `POST …/:bookingId/keep-waiting`, `…/withdraw` | organiser |
| `POST …/:bookingId/cancel` | organiser, with a `booking_cancel` tap |

Each tap is the existing `POST /approvals`, with exactly the details the API returned, spent once. The worker runs the two new timer kinds. When the table is confirmed or lost, the plan moves (locked → booking → booked, or back) and the group is told.

The reply reader is the recorded one. `TILLY_BOOKING_READER=live` switches it to the configured model provider (with redaction); nothing else changes.

**Phone (apps/mobile/src/features/plan/data/)**

`tillyBookings.ts` is the live `BookingPort` on these routes: it maps the API's 27 states to the 11 the plan screens draw, records each tap with `createApproval`, and polls the status every 5 seconds. Do-it-yourself bookings stay on the phone as before. It is on only when the build sets `EXPO_PUBLIC_TILLY_BOOKING=1` (`LiveBookingPort` in `RootLayout.tsx`); off, the app is unchanged.

## Tests

- Agents: `services/agents/test/pb5-tilly-booking.test.ts`, 23 tests: each demo script end to end, approvals refused, a paused venue, repeated replies, withdraw, cancel, the assistant. Agents lint, typecheck and all tests pass (45 files, 2155 tests).
- Database: `supabase/tests/pb5_demo_booking_agent_test.sql` (RLS, made-up places only, demo-only agent, scrubbing, timers) and `001_coverage_test.sql` lists `demo_venues` as API-only. Full pgTAP run: 59 files, 5204 tests, pass.
- API: `apps/api/test/integration/pb5-tilly-booking.test.ts`, 14 tests on a throw-away database: access, suggest, each script through the worker, the tap spent once, no names in the log, a second attempt after "full", keep waiting, withdraw, cancel, draft replacement, a delisted venue, a repeated delivery, the database refusing a non-demo place, a booking moved by another module, no new draft while the venue may still answer or before the plan has its pick. API lint and typecheck pass. Full API suite: 113 files, 1315 tests pass (plus 10 tests the suite marks as expected to fail).
- Phone: `src/features/plan/__tests__/tillyBookings.test.ts`, 12 tests. Mobile typecheck and lint pass. The plan, shell and night folders: 489 pass, 1 fails on main too (`screens.test.tsx`, "budgets, not-tonight items … never show"; fails the same with this branch's changes removed).

## What's left

- **No demo venues exist anywhere yet.** To try it: add a made-up place named "Something (demo)" and a `demo_venues` row with a script, on a local or staging database only.
- No screens drawn for Tilly's booking chat or the status card beyond the existing booking tracker (prototype v3 draws only the entry points; row 3.5 is not drawn). The tracker shows the mapped states; keep waiting and decline other time have routes but no buttons yet.
- `hand_to_desk` and `notify_organiser` actions are only logged: no desk item and no push to the organiser yet. The group hears only on confirmed or lost.
- The plan status moves only from `locked`.
- The binder in `agent/binder.ts` is a copy of G4's self-booking binder; fold the two together when the route tables are merged into `routes`.
- Going live (real venues) needs a new migration to lift the demo-only trigger and Nilay's yes.

## Review and checks

One round, Opus, on the whole branch (migration, RLS, booking state, taps). No blockers. It confirmed that every message needs a fresh, matching organiser tap spent once, that the agent stays on demo venues, that repeats are stopped, and that logs carry ids only.

**Majors, both fixed (each has an API test that fails without the fix):**

1. Another module could change a Tilly booking without the agent: G4's self booking withdraws it, and a check-in completes it. The agent's next timer or the venue's reply then wrote the old state back, which could confirm a withdrawn table. Now the booking row's state wins: the agent's memory is settled to it, and its timers and the venue's scripted answers are cancelled (`settleIfMovedElsewhere` in `store.ts`). The status shows the row's state.
2. A new draft was allowed while the venue could still answer (`no_reply`), or while a table was confirmed on a plan that was not yet locked. Now a draft needs the plan to be `locked` or `booking`, and `no_reply`, `confirmed` and `completed` all block a new one.

**Minors fixed:**

- The worker now locks the plan before the booking, in the same order as the routes, so a tap and a venue reply cannot deadlock.
- A refused tap is now answered after the commit, so its refusal stays in the log.
- Phone: an unsent draft no longer shows as "Sending", and an expired request shows as "no reply" instead of "declined".

**Minors left open:**

- **Organiser handover:** the booking keeps the first organiser. After a handover, the new organiser's taps are refused ("The details changed"), and follow-ups go out under the first organiser's tap. Fix: on handover, withdraw the Tilly booking or re-bind it. This is close to major once real venues are on.
- **Phone states:** `send_failed` and `venue_opted_out` still show as "declined". `needs_info`, `deposit_info` and `human_review` show as plain waiting, and the API's own headline and buttons are not shown. A counter that was already accepted still shows the counter screen. Fix: pass `status.headline` and `status.actions` to the tracker.
- **Members can read `bookings.agent_memory`** through the existing member read on bookings. It holds the approval id and the timers; names and notes are already on the plain columns. Fix: a column grant, or leave it out of member reads.
