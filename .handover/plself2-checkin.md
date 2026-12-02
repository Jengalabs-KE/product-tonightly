Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high

What I did: Copied attempt 1's finished work (check-in only for a person who is In, only inside the window, never on a closed plan) onto this branch, with my own trailer. Did not redo it.
Added the three one-line window fixes to the three older tests in `bookings-self.test.ts` (no assertion changed).
Re-checked: typecheck and lint pass; the full API suite passes 255 of 255 on my own local database.

Files changed:
- Copied from attempt 1 (`origin/claude/plself2-checkin-a1-33pxbv`), which had brought most of them from `oracle/plself`, in commit 1fc4d78: apps/api/src/modules/approvals/gate.ts, apps/api/src/modules/approvals/standing.ts (new), apps/api/src/modules/bookings/self/** (new; `routes.ts` carries the check-in change and the two named window constants), apps/api/test/contract/approvals-standing.test.ts (new), apps/api/test/contract/bookings-self-checkin.test.ts (new, attempt 1's 20 tests), apps/api/test/contract/bookings-self-helpers.ts (new), apps/api/test/contract/bookings-self.test.ts (new), packages/contracts/src/bookings.ts (new), supabase/migrations/20261205120000_g4_01_self_booking.sql (new), supabase/tests/g4_self_booking_test.sql (new).
- Mine, commit 137a9ce: apps/api/test/contract/bookings-self.test.ts (three added lines only).
- .handover/plself2-checkin.md

Wiring files touched: none beyond the G4 migration file above, which is on the list as "(wiring)". I did not change it.

Tests run and result:
- Base for the diff: 12413b1. Every commit carries the Part-Token line (the awk check printed nothing).
- `pnpm install --frozen-lockfile`: installed; pnpm then printed "Ignored build scripts: esbuild, sharp" (expected, nothing needs them).
- Built `@tonightly/huddle-engine`, `@tonightly/geo`, `@tonightly/contracts`.
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no output), run after the Step 3 lines.
- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no output), run after the Step 3 lines.
- Full API suite, `vitest run` in apps/api, on my own local database `tonightly_api_test` with `TEST_DB_REUSE=1`:
  `Test Files  22 passed (22)`
  `Tests  255 passed (255)`
- The three booking files alone (`bookings-self`, `bookings-self-checkin`, `approvals-standing`): `Test Files  3 passed (3)` / `Tests  57 passed (57)`.
- Not run: SQL tests in `supabase/tests/*.sql` (no SQL changed in this attempt).

How the database was built (environment only, nothing in the repo):
- No Docker here. I used the container's Postgres 16 with postgis (apt) and pgvector 0.8.0 built from source (the apt version, 0.6.0, has no `sparsevec`, which a migration needs).
- A new database `tonightly_api_test`. Stand-in schemas for Supabase's auth, realtime, vault and storage, all 44 repo migrations, plus `20261203140000_g2_01` and `20261203140100_g2_02` copied from `origin/oracle/p11schema` into the scratchpad (never into the repo). The G4 migration needs the G2 ones.
- I never used or reset the container's `TEST_DATABASE_URL` (it names `transport_os_test`, another project's). Every database command pointed at `tonightly_api_test`. To log in without changing any password I added a `trust` line in the container's `pg_hba.conf` for that one database name on 127.0.0.1.
- Difference from attempt 1: attempt 1 saw 2 failures (`wiring2` storage.buckets and `privacy`, "the address and the guest list never leak"). In this run both pass. `wiring2` passes because my stand-in has a storage schema. `privacy` failed in my first run only because my stand-in `auth.uid()` was wrong (an empty setting hid the real value); I fixed the stand-in and it passes. So `privacy` was a stand-in problem in attempt 1 too, not a base failure. Treat that as a correction to attempt 1's note.

Self-check against the brief:
- "A person not In is refused check-in" (bookings-self-checkin.test.ts): true. The handler refuses anyone whose state is not `in` with 403 `forbidden`. Tests: "a member whose answer is maybe / out / invited is refused (403), nothing changes" (3 cases; each checks booking, log and plan are unchanged, then an In member still can); "a person not In is refused on an unanswered booking too"; "a member the organiser has not approved yet, and a stranger, still learn nothing (404)". All pass in this run.
- "Check-in before and after the window is refused, each edge": true. Tests: "before the window is refused on a confirmed / unanswered booking" (121 min, 61 min, 5 days early); "just inside the opening edge works (59 minutes early)"; "after the window is refused" (4 h 1 min and 1 day late); "just inside the closing edge works (3 hours 59 minutes late)"; "the window follows the confirmed time when the venue offered another time". Window is 60 minutes before to 4 hours after, in `CHECK_IN_OPENS_BEFORE_MS` and `CHECK_IN_CLOSES_AFTER_MS` in `routes.ts`.
- "Check-in on a closed or called-off plan is refused": true. Tests: "a cancelled / expired / happened plan takes no check-in (409 plan_closed), the booking stays as it was"; "a confirmed table on a closed plan is refused too"; "after the organiser cancels the plan through the API, a member's check-in is refused".
- "A normal check-in still works": true. Tests: "a member who is In checks in"; "the organiser is In and checks in too"; check-in now, 10 and 59 minutes ahead pass.
- "The older self-booking tests pass (bookings-self.test.ts)": true. The three that failed in attempt 1 (about lines 161, 177, 213) now pass with the three added lines; the whole file passes in the full run.
- "The hand-over says Status: finished and is pushed": this file, pushed on `claude/plself2-checkin-a2-dy2zti` (check with `git show origin/claude/plself2-checkin-a2-dy2zti:.handover/plself2-checkin.md`).

Known limits (carried from attempt 1):
- The window is judged against the server clock at the moment of the tap. Edges are tested at 59/61 and 239/241 minutes, not to the second.
- "Not In" means state is not `in`: invited, maybe and out are refused. A web guest is refused earlier by the binder (403 `guest_not_allowed`), as before.
- Error codes are the contract's existing ones (`forbidden`, `plan_closed`, `conflict`). The app cannot tell "too early" from "too late" by code, only by message. A new code would need `packages/contracts/src/common.ts`, which is not on this part's list.
- The closed-plan check uses the plan row locked at the start of the same transaction, so a plan cancelled a moment earlier is seen.
- The Step 3 lines move the booked time to "now" in the three older tests. They do not test the window; the new file does.

What is left or risky:
- Docs not updated, as the brief said to leave them: `apps/api/src/modules/bookings/self/README.md` (the check-in row) and the header comment in `packages/contracts/src/bookings.ts` ("Check in: any approved member") should say "a member who is In, from 60 minutes before the table to 4 hours after, and not on a closed plan".
- For G3, not done here: when a plan is cancelled, a self booking stays `handed_off` (B09's `cancelPlan` leaves it). This part only stops check-in from turning it into `completed`.
- The G4 migration and its tests need the G2 migrations from `oracle/p11schema`, which are not on main. That branch must merge first, or with it.
- Other review minors from attempt 1's round 1 (other than the two this part closes) were not touched.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
