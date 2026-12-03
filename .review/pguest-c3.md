Check: 3
Fixed: (pending test run)
Still open: (pending test run)
Tests: (pending)

# Targeted check 3: pguest, after dbtest and fixz

Draft written from reading the fix diff (`git diff c3fd48db 0a45b3a8 -- apps packages`), before any test run.
Verdicts are filled in from the test run below.

`oracle/pguest` lacks the G2 migrations (`supabase/migrations` on the branch stops at `20261203130100_b46_03`).
Nothing was ported, copied or merged onto the branch. The run is on a throw-away copy of `origin/main` at
`b90183833aaad8463f6a85e652509f21754c843e` with the branch's six files laid over it. G2 is on that `main` as
`20261204130000_g2_01_group_loop.sql`, `20261204130100_g2_02_holds_approvals.sql`, `20261204130200_g2_03_swap_cancel_gate.sql`.

## Read first: `main` already has the guest page, without these fixes

`main` already holds pguest as one squashed commit, `cfd6a7d3` "Merge pguest: Plansy guest page v2 (section 10
item 12)", 3 Dec 00:14, "From oracle/pguest at c3fd48dbe ... approved by Nilay 3 Dec (review escalation)". It is a
single-parent commit, so git does not know the branch is in `main`.

What that means today:
- r2-1's danger (every guest call answers 500 for lack of G2) cannot happen on `main`: `main` has both the routes and G2.
- `main` runs the routes as they were at `c3fd48db`: withdrawn options listed and votable (c2 #2), a party code opens
  the plan routes (c2 #3), Maybe/Pass on B deletes the pick on A (c2 #4), and a locked or RSVP plan refuses a
  guest's join, in or out and name (fixz's major). Every RSVP plan's guest link is broken on `main` until the fixes land.
- The six overlay files on `main` equal `c3fd48db` exactly (`git diff --stat c3fd48db origin/main -- <six files>` is
  empty; `git log 7cf1cff0..origin/main` touches none of them). So the overlay undoes nothing of `main`.

What merging the branch into today's `main` does (`git merge-tree --write-tree HEAD origin/main`, nothing merged):
5 conflicts, all caused by the squash.
- add/add in `apps/api/src/modules/guests/routes.ts`, `apps/api/test/guests/guest-routes.test.ts`,
  `packages/contracts/src/guests.ts`: take the branch side (it is `main`'s version plus the fixes).
- import lines in `apps/api/src/app.ts` (main adds `nightHandlers`) and `packages/contracts/src/routes.ts` (main adds
  `night` and `notify` imports): keep `main`'s lines; the branch adds nothing there that `main` lacks.
- Everything else merges clean; the two new `_e2e` files and `e2e-seed.ts` are new to `main`.
A wrong pick (taking `main`'s side on the guest files) silently drops all four fixes and both new tests.

## Run so far (main copy at f3e7a3e4; `main` moved from b9018383 during the check, only mobile and docs files, none of the six)

- `TEST_DB_NAME=tonightly_pguest_chk3 bash apps/api/scripts/test-db.sh`: `Built tonightly_pguest_chk3 from 48 migrations.`
- G2 pgTAP: `g2_group_loop_test.sql ....... ok`, `g2_holds_approvals_test.sql .. ok`, `Files=2, Tests=220`, `Result: PASS`.
- `vitest run test/guests --reporter=verbose`: all 9 committed tests pass, including the five new ones
  ("(fixz)" x2, "(r-c2 #2)", "(r-c2 #3)", "(r-c2 #4)").
- Probe tests I wrote in the copy only (never committed), on the same database: 5 of 5 pass after one fix to my
  own probe (it first used an older-flow plan, which refuses an early lock with `quorum_not_met`).

## Items (verdicts pending the run)

- r2-1: pending.
- c2 #2 (withdrawn options): code fixed in both queries (`routes.ts:81`, `:198`). Test "(r-c2 #2)". Pending run.
- c2 #3 (party code): code fixed (`routes.ts:48`). Test "(r-c2 #3)". Pending run.
- c2 #4 (Maybe/Pass keeps the pick): code fixed (`routes.ts:202-207`). Test "(r-c2 #4)". Pending run.
- fixz's major (locked/RSVP plan): code fixed (`routes.ts:40`, `:180`, `:226`, `:237`). Tests "(fixz)". Pending run.

## New findings (from reading; to be confirmed by the run)

1. [major] `apps/api/src/lib/http.ts:92`, `apps/web/app/(guest)/_lib/guest/backend.ts:38` The rate-limit bucket.
   Every guest call reaches the API from the web server and sends no caller address, so the API counts all guests
   under one key, `ip:<web server>`. It is not only guests: every other signed-out call the web server makes (party
   pages and RSVPs, the old guest page, public place pages) lands in the same bucket. Limits: `read` 600 a minute,
   `write` and `vote` 120 a minute (`apps/api/src/lib/limits.ts:22-27`). A guest page reads about 4 times a minute,
   so about 150 open guest pages across all plans, or one person scripting `/guest-api/<code>`, fills it, and then
   every guest everywhere sees "We can't open this right now" for up to a minute. The web route has no limit of its
   own. Same bucket lets one caller post joins without a cookie and fill a plan to `plan_full` with "Guest" rows.
   Level: major, not blocker. A real case (a busy Friday night, or one noisy caller) gives every guest a broken
   page; no data is lost or exposed. It is already on `main` (cfd6a7d3), so it does not argue against merging the
   fixes, but it should be settled before guest links go public. Suggested fix (needs a decision, outside this
   part's files): the web server sends the guest's address in a header signed with a shared secret (or
   `x-forwarded-for` with `TRUST_PROXY=1` limited to the web server's address), the API counts guest routes by that
   address and by token, and `/guest-api/<code>/join` gets a per-address limit in the web route too.
2. [minor] `packages/contracts/src/guests.ts:13-14` The contract still says "answer out clears the guest's pick ...
   saying in again keeps no old pick". Since fixz, on a locked, booking or booked plan "out" keeps the pick, and "in"
   again brings it back (`routes.ts:229`). The code's rule is sensible; the comment contradicts it. Fix: say "while
   the plan is open" in that line.
