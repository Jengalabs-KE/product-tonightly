# Hand-over: plself rev2 (review round 2)

Status: finished
Model: opus, effort: high
Reviewer: a fresh cloud session. It did not write this code and is not a resumed builder.

## What I reviewed

The fix diff since round 1 on `oracle/plself`: commits 422ed9a and ffacbf2 (merged as 0824da7).
- `apps/api/src/modules/bookings/self/routes.ts`: check-in on an unanswered self booking.
- `apps/api/test/contract/bookings-self.test.ts`: two tests.
- `.handover/plself-fix1.md`.
I checked them against round 1's findings (`.review/plself-r1.md`), plan/12 (T9b, T11, row 40, K20) and the
review brief's Done when.

## Result

See `.review/plself-r2.md`: 3 findings, 0 blockers, 1 major, 2 minors. Verdict: fix needed.

- Round 1's only major (check-in refused on an unanswered self booking) is **fixed, with a test, and
  the test passes**. Check-in on `handed_off` self bookings now ends as `completed`, `user_reported`,
  `confirmed_slot = requested_slot`, with `arrived_at` set. It stops the K12 timers, writes one log row
  and moves the plan to `happened`. Drafts waiting for the organiser's OK, a `counter_offered` booking
  waiting for an OK, and ended bookings are still refused (tested, and probe P3).
- The major in round 2 is a process one. The fix builder did not run the tests (no Docker in its
  container), and the brief counts a missing full run as a major. The fix is to paste a server run
  into `.handover/plself-fix1.md`. My own run below shows the code passes.
- Two minors: the fix widens round 1's minor 2 (check-in has no time window and no "in" check), and
  check-in has no closed-plan check. Both are now reachable on unanswered bookings.
- Round 1's minors and lows (2 to 9) were not touched: the fix diff changes only check-in. They still
  stand for OPEN-ITEMS.md.

This was round 2 of 2 (normal build). Under decision 144, the major is fixed next and gets one targeted
check (`.review/plself-c1.md`). No blocker, so Nilay does not need to be told under the round rules.

## Checks I ran (cloud container, branch as it is at 0824da7)

Set-up, environment only, nothing committed:
- I started dockerd and a `supabase/postgres:17.6.1.054` container named `supabase_db_tonightly` on
  port 54422.
- I added stubs for realtime.messages, realtime.send, realtime.topic, auth.jwt() and three
  storage.buckets columns.
- I copied G2's two migrations and two SQL tests from `oracle/p11schema` in, untracked (listed in
  `.git/info/exclude`).
- The container's environment had a `TEST_DATABASE_URL` for another project, so I pointed it at the
  test database. I built the workspace packages huddle-engine, geo and contracts.

- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no problems).
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no output).
- G4 tests (`vitest run test/contract/bookings-self.test.ts test/contract/approvals-standing.test.ts`):
  `Test Files  2 passed (2)` / `Tests  37 passed (37)`.
- Full API suite (`vitest run`, fresh database, `Built tonightly_api_test from 46 migrations.`):
  `Test Files  2 failed | 19 passed (21)` / `Tests  2 failed | 233 passed (235)`. The 2 failures are
  the same base failures round 1 recorded, and they also fail on main alone:
  - `sign-in.test.ts`: `column a.phone does not exist`. The bare image's auth.users lacks GoTrue columns.
  - `privacy.test.ts`: "the address and the guest list never leak...".
  The suite has 1 more passing test than in round 1 (the fix's new test).
- I did not run the SQL tests: the fix changed no SQL.

Reviewer probes (a temporary test file, deleted, not committed):
- **P1.** The table is 5 days ahead and the self booking is unanswered. A member's check-in gives 200:
  `completed`, "Checked in", and the plan is `happened`. The organiser's "no" then gets 409, and their
  cancel gets 409 (finding 2).
- **P2.** The organiser cancels the plan through B09's cancelPlan, then a member checks in. The result
  is 200 and `completed`, with the plan still `cancelled` (finding 3).
- **P3.** A draft the organiser approved (now `handed_off`) can be checked in: `completed`, 0 open K12
  timers, 3 log rows. A `counter_offered` booking waiting for an OK gets 409.

## Done when, line by line (after the fix)

| Done when line | Result |
|---|---|
| Self booking recorded; plan shows Booked | Tested; passes |
| "Did they say yes?" yes, no, another time; "no" goes back to `locked` | Tested; passes |
| One log row per change; rows cannot be changed or deleted | Tested; passes. The fix's check-in writes one row (log count 2 in the new test) |
| Inside the limits goes through; outside asks; a test per limit | Tested; passes. Round 1 minors 3 and 4 still stand |
| Guest, non-organiser member and outsider refused on approve and book | Tested; passes |
| Check-in once; a second is refused | Tested; passes. The fix adds the unanswered case |
| Hold or change request in the desk queue with its alarm; nothing sent | Tested; passes |

I did not have the build brief's own Rule lines (no copy in the repo). I checked the rules that the
review brief and plan/12 state.

## Founder said

(nothing)
