Status: finished
Model and effort I ran as: opus, medium
What I did: Built G4 in the API. The organiser records a booking made by phone, message or walk-in, answers "Did they say yes?" (yes, no, another time), cancels it (the text is given; nothing is sent) and anyone in checks in once. Every change writes one append-only booking-log row (`booking_events`).
Standing approvals set limits for group size, spend a head and time window. Inside the limits a booking goes through; outside, it waits for the organiser's OK. Hold and change requests go to a desk queue with a 15-minute alarm; nothing is sent.
Also added one migration that only adds (`*_g4_01_self_booking.sql`), its pgTAP test, contract types, and the gate for G2's hold approvals (`useStandingApproval`, `stopStandingApprovals`) for G8.

Files changed:
- packages/contracts/src/bookings.ts (new: types and the route table `selfBookingRoutes`)
- supabase/migrations/20261205120000_g4_01_self_booking.sql (new, adds only)
- supabase/tests/g4_self_booking_test.sql (new)
- apps/api/src/modules/bookings/self/{README.md, access.ts, binder.ts, contract.ts, desk.ts, index.ts, routes.ts} (new)
- apps/api/src/modules/approvals/standing.ts (new); apps/api/src/modules/approvals/gate.ts (adds the G2 standing gate)
- apps/api/test/contract/bookings-self.test.ts, bookings-self-helpers.ts, approvals-standing.test.ts (new)
- .handover/plself-api.md

Tests run and result:
Setup for this cloud session: a local `supabase/postgres:17.6.1.054` container. The Supabase services are not running, so I added stubs for realtime.messages, realtime.send, auth.jwt() and the newer storage.buckets columns to the container's `postgres` database. That is environment set-up, not repo code. G2's two migrations and two tests were copied from `oracle/p11schema` into the working tree untracked, and listed in `.git/info/exclude`, so the database has the G2 schema. They are not committed and not merged.
- `pnpm install --frozen-lockfile`: installed. It reports ignored build scripts (esbuild, sharp). The workspace dependencies were built with `pnpm --filter "@tonightly/api^..." run build`.
- `pnpm --filter @tonightly/api typecheck`: pass (no output).
- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no problems).
- `pnpm --filter @tonightly/contracts typecheck`: pass. `pnpm --filter @tonightly/contracts lint`: pass.
- `pnpm --filter @tonightly/contracts test`: `Test Files  1 passed (1)` / `Tests  8 passed (8)`.
- G4 contract tests (`vitest run test/contract/bookings-self.test.ts test/contract/approvals-standing.test.ts`), run twice on a reused database: `Test Files  2 passed (2)` / `Tests  36 passed (36)`.
- Full API suite (`pnpm --filter @tonightly/api test`, fresh database, `Built tonightly_api_test from 46 migrations.`): `Test Files  2 failed | 19 passed (21)` / `Tests  2 failed | 232 passed (234)`. The 2 failures are **base failures**: they fail the same way on a database built from main alone, without G2 or g4 (`tonightly_base`):
  - `test/auth/sign-in.test.ts` "accepts a local Kenyan number…": `column a.phone does not exist`. This container's `auth.users` comes from the bare Postgres image, without GoTrue's columns.
  - `test/parties/privacy.test.ts` "the address and the guest list never leak…": `expected { d: 0, r: [], m: 0 }`. It fails on the base database too.
- `supabase/tests/g4_self_booking_test.sql`: `1..42`, 42 ok, 0 not ok.
- Every SQL test in `supabase/tests` on the database with G2 and g4: all pass except two base failures that are the same on main alone:
  - `001_coverage_test` test 11 "service-only tables are not granted to anyone": extra `plan_night` and `upload_links`. 1463 ok, 1 not ok (on main alone: 1391 ok, 1 not ok, the same test).
  - `015_b09_api_test`: `ERROR: column "phone" does not exist`. Same environment cause as above; same on main alone.
  - G2's own tests still pass with g4 on top: `g2_group_loop_test` 132 ok, `g2_holds_approvals_test` 81 ok.
- Integration check, not committed: I added the README's mount line and the `extraRouteTables` entry to `src/app.ts` locally. `test/route-table.test.ts` gave `Tests  8 passed (8)` and typecheck was clean. Then I restored `app.ts`.

Self-check against the brief:
- An organiser records a self booking and the plan shows Booked. Test "the organiser records a booking they made by phone; the plan shows Booked" checks `plan.status = booked` through `getPlan` and the label "Confirmed by you". Walk-in: test "a walk-in is booked at once, labelled Walk-in".
- "Did they say yes?" closes the self route with yes, no or another time, and 'no' puts the plan back to choosing. Tests "yes: confirmed by you…", "no: the booking is declined and the plan goes back to choosing (locked, no live booking)" (it also books the next place at once) and "another time: accepting the venue's time confirms at that time". "Choosing" is read as plan/12 T9b: the plan goes back to `locked`, keeps its place, and has no live booking.
- Every booking change writes one booking-log row, and a log row cannot be changed or deleted. Test "every change writes exactly one row; a row cannot be changed or deleted" counts rows after each step and tries update and delete as the owner and as the service key. Every other route test checks `logCount`, including the refusals, which write none. The SQL test (section 2) checks the same rules in the database.
- A booking inside a standing approval's limits goes through without asking; one outside any limit asks the organiser (test per limit). Tests: "inside every limit…", "group size over the limit asks the organiser; their OK books it", "spend a head over the limit…", "spend a head that nobody knows…", "a table time outside the window asks the organiser", "several limits at once are all named", and "'another time' outside the window waits…".
- A guest token, a non-organiser member and an outsider are each refused when they approve or book. Tests "a web guest, a member who is not the organiser and an outsider are each refused on every booking route" (403 `guest_not_allowed`, 403 `forbidden`, 404 `not_found` on record, answer, approve, cancel and desk), "…can never set, stop or approve" (the limits and approve), "the old tap system refuses the same people: POST /approvals…" and "no token, a forged token and a signed-out session are refused". In the database: "the database refuses limits set by anyone but the organiser…" and SQL sections 3 to 5.
- Check-in marks the booking arrived once; a second check-in is refused. Test "marks the booking arrived once; a second check-in is refused; the plan has happened" (409 for the organiser and the member, no extra log row, and the database refuses to move `arrived_at`). Also "only a confirmed table can be checked in". The SQL test (section 1) covers the same.
- A hold or change request lands in the desk queue with its alarm time and sends nothing. Tests "a hold request lands in the desk queue with its asked time and a 15-minute alarm, and sends nothing" and "a change request names the live booking…". Both compare counts in notifications, booking_messages, job_timers, agent_actions and bookings before and after. Also "the asked time and the alarm come from the database clock…" and SQL section 4.
- My tests cover each line above: the names are listed above.
- The hand-over says `Status: finished` and is pushed: this file, on `claude/plself-api-a1-6hktgl`.

Known limits:
- Written against G2 as it is on `oracle/p11schema`, which is not on main. The g4 migration fails without G2's migrations (`handed_off` and `booking_selfcheck` are G2's). Merge G2 first.
- The routes are not mounted in `src/app.ts`; that file is not mine (see "What is left"). Until then the API serves none of them, and the tests mount them on the test app.
- The co-organiser cannot book, answer, cancel or ask the desk. Plan/12 T7 lets the co-organiser book, but this brief says a member who is not the organiser can never book, and the stricter rule wins.
- With no standing approval set, the organiser's own tap books, with no extra OK. A spend a head nobody knows, or quoted in another currency, counts as outside the limits (`spend_unknown`).
- Check-in is any approved member, the organiser included, and only by the app (web guests are refused). It moves the plan to `happened` (T11). It does not touch B16's `plan_night` "We're here".
- `booking_desk_requests` has no `job_timers` alarm row. The alarm is the `alarm_at` column, and G8's console reads it, because a new timer kind would change G2's constraint. "Wrong number" and "Still waiting" from plan/12 section 3 are not built; the brief names yes, no and another time.
- Booking codes are 6 random characters with no retry. A clash (about 1 in 10^9) returns 409 "That already exists."
- The 1:1 security review this brief names (security-review, approvals and guest access) is for review 1. I checked it myself only, as listed above.

What is left or risky:
- For the integrator, two lines in `apps/api/src/app.ts` plus one import (all three in `bookings/self/README.md`):
  - `import { mountSelfBookings, selfBookingRoutes } from "./modules/bookings/self";`
  - in `extraRouteTables`: `selfBookings: selfBookingRoutes, // G4`
  - the one mount line, in `buildApp` after `mountAsk(app, deps);`: `mountSelfBookings(app, deps); // G4's table (extraRouteTables.selfBookings)`
  - Then remove `mountG4` from `test/contract/bookings-self-helpers.ts`. Later, export `./bookings` from `packages/contracts/src/index.ts` and drop `bookings/self/contract.ts`, which imports the contract by relative path.
- Merge order: G2 (`oracle/p11schema`) before this branch.
- The two base API failures and the two base SQL failures above are not mine; I left them alone.

## Founder said
nothing
