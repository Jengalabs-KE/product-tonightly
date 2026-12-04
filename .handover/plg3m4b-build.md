Status: finished
Model and effort I ran as: sonnet, high
What I did: Moved the organiser hand-over into plans/handover.ts and made afterMemberLeaves call it, so "Can't make it" (removeMember) and "Leave the first plan?" follow one rule: co-organiser first, else first approved joiner (people who are out last), else the plan is cancelled and its timers stop.
The new member's role is set before plans.organiser_id. With a booking the plan keeps its status, the booking is not touched, and a plan_changes row (what 'booking', by_kind 'system') flags the name change for the venue. Nothing is sent.
I also bump the plan version and move its open timers to it, so the deadline timer does not go stale after a hand-over (the database already bumps the version when a co-organiser's role changes).
Files changed: apps/api/src/modules/plans/handover.ts (new); apps/api/src/modules/plans/fork.ts; apps/api/test/contract/plans-handover.test.ts (new); .handover/plg3m4b-build.md
Wiring files touched: none (routes.ts needed no change: removeMember already calls afterMemberLeaves)
Tests run and result:
- `pnpm lint` in apps/api (eslint .): pass, no output after `eslint .`
- `pnpm typecheck` in apps/api (tsc --noEmit): pass, no output. The workspace packages geo and huddle-engine had to be built first with `tsc -p tsconfig.build.json`; their dist folders are not in git.
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: could not run here. turbo's package build fails with "Exec format error" in this box, so I ran lint and typecheck of the API directly, as the brief allows.
- `apps/api/test/contract/plans-handover.test.ts` (15 tests) and `plans-fork.test.ts`: NOT RUN, needs the database. vitest stops at the global setup (`apps/api/scripts/test-db.sh` needs Docker and the supabase container; there is no Docker here, and the local Postgres has no PostGIS). Result: "Test Files no tests, Errors 1 error". They are not counted as passed.
Self-check against the brief:
- Co-organiser who joined after another member becomes organiser, role `organiser`, no co-organiser after: written in plans-handover.test.ts ("a co-organiser who joined after another member..."); not run, needs the database. Code: role updated first, the database trigger clears plans.co_organiser_id.
- Without a co-organiser the first joiner takes over, out people last, unapproved never: test "takes over; people who are out come last; unapproved joiners never" and two edge tests; not run, needs the database. Code keeps `order by (role = 'co_organiser') desc, (state = 'out'), created_at, user_id`, `join_approved` only.
- Nobody left: plan cancelled, no organiser, timers stop: test "the plan is cancelled, has no organiser and its timers stop"; not run, needs the database. Same statements as before.
- With a booking: stays `booked`, name change flagged, nothing sent: test "the plan stays booked, the booking is untouched..."; checks the booking row, its messages and events are unchanged and no venue job is queued; not run, needs the database.
- Non-organiser leaving changes no organiser: three tests (member leaves, organiser removes a member, co-organiser leaves); not run, needs the database.
- "Leave the first plan?" by an organiser hands over by the same rule: two tests (with and without a co-organiser); not run, needs the database.
- Hand-over says `Status: finished` and is pushed: see `git log` of the branch.
Known limits:
- None of the new database tests were run, so the SQL is checked only by reading the migrations (g2_01, g2_04) and by lint and typecheck. They need a run on the server (`pnpm --filter @tonightly/api test:db`, then vitest on plans-handover.test.ts and plans-fork.test.ts).
- A booking counts as "standing" unless its state is draft or finished (declined, no_reply, expired, send_failed, withdrawn, cancelled_by_user, cancelled_by_venue, venue_opted_out, completed, no_show, released). The flag is one plan_changes line; it does not say which booking, and the card will show it as the latest change.
- No notification is sent to the new organiser, and the plan_changes line does not name anyone.
- Account deletion is not part of this (the brief says so).
- With nobody left, a plan with a booking is cancelled as today; the booking is not cancelled here.
What is left or risky:
- The change message to the venue (the part that reads the plan_changes line `what = 'booking'`, summary "The organiser changed. The name on the table changes once the new organiser confirms it.", by_kind 'system') is for a later part. The exported constant `TABLE_NAME_CHANGE_LINE` in handover.ts is that text.
- `bookings.organiser_id` (set by trigger g2_booking_scope only when a booking row is written) still names the leaver until the booking is next written. A fix needs a migration, so I did not make it. Proposed: `20261206xxxxxx_plg3m4b_booking_organiser_follows_plan.sql`, a trigger on `public.plans` after update of organiser_id that sets `bookings.organiser_id` to the new organiser for that plan's bookings. It must handle the unique index `bookings_one_hold_per_organiser_night` (a hold by the new organiser on the same night).
- Trigger `g2_co_organiser_left` stops the standing approvals of a co-organiser whose role changes, which includes becoming organiser. So the new organiser's old standing approvals as co-organiser stop (they must tap again). That looks right but is a database rule I did not change.
- Must not run beside plg3h (brief): this part touches only plans/handover.ts, plans/fork.ts and one new test file.

## Founder said
nothing
