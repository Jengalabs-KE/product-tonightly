Check: 3
Fixed: 3
Still open: 0
Tests: pass

# Targeted check 3: pguest, after dbtest and fixz

Plain summary: the three open majors are fixed, each with a test that fails without its fix. All tests pass on a
real database with G2 and against the real API in a browser. One new major was found (the shared rate-limit
bucket). It is already on `main` and does not argue against merging these fixes, but a major left open goes to
Nilay (decision 144): **Nilay, please decide finding 1 before guest links go public.**

`oracle/pguest` lacks the G2 migrations (`supabase/migrations` on the branch stops at `20261203130100_b46_03`).
Nothing was ported, copied or merged onto the branch. Everything ran on a throw-away copy of `origin/main` at
**`f3e7a3e4`** with the branch's six files laid over it. (`main` moved from `b9018383` to `f3e7a3e4` during the
check; the two new commits touch only mobile files and `docs/OPEN-ITEMS.md`.) G2 is on that `main` as
`20261204130000_g2_01_group_loop.sql`, `20261204130100_g2_02_holds_approvals.sql` and
`20261204130200_g2_03_swap_cancel_gate.sql`.

## Read first: `main` already has the guest page, without these fixes

`main` already holds pguest as one squashed commit: `cfd6a7d3` "Merge pguest: Plansy guest page v2 (section 10
item 12)", 3 Dec 00:14, "From oracle/pguest at c3fd48dbe ... approved by Nilay 3 Dec (review escalation)". It has a
single parent, so git does not know the branch is in `main`.

What that means:
- r2-1's danger (every guest call answering 500 for lack of G2) cannot happen on `main`: it has both the routes and G2.
- `main` runs the routes as they were at `c3fd48db`. I ran the branch's tests against `main`'s own `routes.ts`
  (output below): 5 of 8 fail. So on `main` today a withdrawn option is listed and votable, a party code opens the
  plan routes, Maybe or Pass on one option deletes the pick on another, and a locked or RSVP plan refuses a guest's
  join, in or out and name. **Every RSVP plan's guest link is broken on `main` until this branch lands.**
- The six overlay files on `main` equal `c3fd48db` exactly (`git diff --stat c3fd48db origin/main -- <six files>`
  is empty; nothing on `main` since has touched them). So the overlay undid nothing of `main`.

What merging the branch into today's `main` does (`git merge-tree --write-tree HEAD origin/main`, nothing merged):
5 conflicts, all caused by the squash, all mechanical.
- add/add in `apps/api/src/modules/guests/routes.ts`, `apps/api/test/guests/guest-routes.test.ts` and
  `packages/contracts/src/guests.ts`: take the branch side (it is `main`'s version plus the fixes).
- Import lines in `apps/api/src/app.ts` (`main` adds `nightHandlers`) and `packages/contracts/src/routes.ts` (`main`
  adds the `night` and `notify` imports): keep `main`'s lines. The branch adds nothing there that `main` lacks.
- Everything else merges clean. `e2e-seed.ts` and the two new `_e2e` files are new to `main`.
- Trap for the merge seat: taking `main`'s side on the three guest files silently drops all four fixes and their tests.

## Verdicts

- **r2-1 [major]: Fixed.** G2 is on the database; `guest-routes.test.ts` passes there (9 of 9 in `test/guests`);
  the guest browser suite passes against the real API (20 of 20). The 500 risk on merge is gone because `main`
  already has G2.
- **c2 #2 [major] withdrawn options: Fixed.** `and pi.status = 'active'` in the list (`routes.ts:81`) and in the vote
  check (`routes.ts:198`). Test "(r-c2 #2)" passes; on `main`'s old routes it fails: `expected [ …(2) ] to deeply
  equal [ Array(1) ]` (the withdrawn option is still listed).
- **fixz's major [major] locked or RSVP plan: Fixed.** Join, in or out and name are taken while gathering, voting,
  locked, booking or booked; votes only while open; nothing after `happened` (`routes.ts:35-40`, `:180`, `:197`,
  `:226`, `:237`). Tests "(fixz)" x2 pass; on the old routes both fail with `This plan is decided. Answers are
  closed.` The browser RSVP tests pass at 390 and 1440.
- c2 #3 [minor] party code: Fixed. `and p.kind = 'plan'` (`routes.ts:48`). Test "(r-c2 #3)" passes; on the old routes
  `expected 404 link_gone, but the call succeeded`.
- c2 #4 [minor] Maybe or Pass kept the pick: Fixed. Only In moves the pick (`routes.ts:202-207`). Test "(r-c2 #4)"
  passes; on the old routes `expected [ false, false ] to deeply equal [ true, false ]`.
- No secrets, personal data or `main` changes: clean. Test names are made up ("Zuri", "Baraka", "Late"); the only
  credential is the local stack's default `postgres:postgres` in the e2e config's local default. The fix commits
  are by `jenga-cloud` with no AI credit line. None of `c3fd48db..0a45b3a8` is on `main`.

## The new answer rule, attacked (item 3)

Probe tests I wrote in the copy only, never committed, on the same database. Every guest voted In first, then the
plan was moved to each status (as the existing tests do). Result table, as printed by the run:

| Status | get | join | vote | out | in | name |
| --- | --- | --- | --- | --- | --- | --- |
| gathering, voting | ok | ok | ok | ok | ok | ok |
| locked, booking, booked | ok | ok | 409 plan_closed | ok | ok | ok |
| happened | ok | 409 plan_closed | 409 plan_closed | 409 plan_closed | 409 plan_closed | 409 plan_closed |
| cancelled, expired | 404 link_gone | 404 link_gone | 404 link_gone | 404 link_gone | 404 link_gone | 404 link_gone |

This matches the member rule on `main` (`setMyState` refuses only cancelled, expired and happened).

- Full plan (locked, `max_members` reached): a new join is `409 plan_full`; an existing guest still says out and in. Pass.
- Link switched off (`anyone_with_link: false`, locked): a stranger's read and a join are `404 link_gone`; a guest who
  already joined still reads, says out and renames (`{"guestGet":"ok","guestOut":"ok","guestName":"ok"}`). Sensible,
  but the contract says otherwise: finding 3.
- Approval needed (locked): the guest joins, is not counted (`inCount` unchanged, `names` null) and stays uncounted
  after saying in. Pass.
- Out then in on a plan locked by the organiser's real "Just pick" (group-loop plan, two guests picked option B):
  - after both said out: plan status, `decided_pitch_id`, the stored `plan_results`, bookings and vote rows are all
    unchanged; the card's winner is still B; "N in" drops by 2; B's In count shows 0;
  - after both said in again: all of the above unchanged again; "N in" is back; B shows 2 In and the guest's pick returns.
  - The organiser's "Pick another" afterwards moved the plan to option A as expected.
  - Booking count: a booking's party size is what the organiser typed when booking (`bookings/self/routes.ts:240`
    uses `body.partySize`), so a guest's late in or out never changes an existing booking. Same as for members.
  - So "out" then "in" on a locked plan changes neither the winner nor the booking.

## New findings

1. [major] `apps/api/src/lib/http.ts:92`, `apps/web/app/(guest)/_lib/guest/backend.ts:41` **All guests share one
   rate-limit bucket.** Every guest call reaches the API from the web server and carries no caller address, so the
   API counts all guests under one key, `ip:<web server>` (`TRUST_PROXY` would not help: the web server sends no
   `x-forwarded-for`). It is not only guests: every other signed-out call the web server makes (party pages and
   RSVPs, the old guest page, public place pages) lands in the same bucket. Limits: `read` 600 a minute, `write` and
   `vote` 120 a minute (`apps/api/src/lib/limits.ts:22`, `:23`, `:29`). An open guest page reads about 4 times a minute, so about
   150 open guest pages across all plans, or one person scripting `/guest-api/<code>`, fills it. Then every guest
   everywhere sees "We can't open this right now" for up to a minute. The web route has no limit of its own, so the
   same gap lets one caller post joins without a cookie and fill a plan to `plan_full` with "Guest" rows.
   Why major, not blocker: a real case (a busy Friday night, or one noisy caller) breaks every guest's page, but no
   data is lost or exposed, and pilot traffic is far below it. Found by reading; the run stayed far under the limits.
   It is already on `main`, so it is no reason to hold back these fixes.
   Suggested fix (needs Nilay's decision; outside this part's files): the web server passes the guest's address in a
   header the API trusts only from the web server (a shared secret, or `x-forwarded-for` with `TRUST_PROXY=1`
   limited to the web server's address); the API counts guest routes by that address and by token; and
   `/guest-api/<code>/join` gets a per-address limit in the web route too.
2. [minor] `packages/contracts/src/guests.ts:13-14` The contract still says "answer out clears the guest's pick ...
   saying in again keeps no old pick". Since fixz, on a locked, booking or booked plan "out" keeps the pick and "in"
   brings it back (`routes.ts:229`; seen in the probe above). The code's rule is right; the comment contradicts it.
   Fix: add "while the plan is open" to that line, and say that on a decided plan the votes stay as its record.
3. [low] `packages/contracts/src/guests.ts:20` "404 link_gone (... link reset or switched off ...)". A guest who has
   already joined keeps reading and answering after the link is switched off (probe above). That is the sensible
   behaviour (they are on the plan); the comment should say switching off stops new people only.

Not new, unchanged from fixz: options added in one call are ordered by id (low).

## Tests run (copy of `main` at f3e7a3e4 plus the six files; heavy commands through the heavy-test gate)

1. `pnpm install --frozen-lockfile --prefer-offline`: installed; ended with the known `ERR_PNPM_IGNORED_BUILDS`
   note (esbuild, sharp).
2. `TEST_DB_NAME=tonightly_pguest_chk3 bash apps/api/scripts/test-db.sh`: `Built tonightly_pguest_chk3 from 48 migrations.`
3. `supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_pguest_chk3 supabase/tests/g2_group_loop_test.sql supabase/tests/g2_holds_approvals_test.sql`: pass.
   ```
   .../supabase/tests/g2_group_loop_test.sql ....... ok
   .../supabase/tests/g2_holds_approvals_test.sql .. ok
   All tests successful.
   Files=2, Tests=220,  1 wallclock secs
   Result: PASS
   ```
4. `pnpm --filter "@tonightly/api^..." build` (geo, huddle-engine: Done), then
   `pnpm --filter @tonightly/api exec vitest run test/guests --reporter=verbose` with `TEST_DB_NAME` and
   `TEST_DATABASE_URL` on that database: the committed tests all pass.
   ```
   ✓ ... join gives a token once; the card needs it for names; a wrong token is 401; an unknown link is 404
   ✓ ... simple mode: In is the pick and moves; Out clears the pick and the guest stops counting
   ✓ ... rename, a bad option and a locked plan
   ✓ ... a locked plan still takes in or out, a name and a new guest; the votes stay as its record (fixz)
   ✓ ... an RSVP plan is locked from the start and a guest can join and answer it (fixz)
   ✓ ... a withdrawn option is not shown and a vote on it is refused (r-c2 #2)
   ✓ ... a party link code does not open the plan guest routes (r-c2 #3)
   ✓ ... simple mode: Maybe or Pass on another option keeps the pick (r-c2 #4)
   ✓ test/guests/window.test.ts > windowOf > turns a Postgres range into ISO times
   ```
   That run also held my 5 probes (4 passed; the 5th failed on my own probe, which used an older-flow plan that
   refuses an early lock with `quorum_not_met`; rewritten on a group-loop plan, it passed: `1 passed | 4 skipped`).
   Without the fixes (`main`'s `routes.ts` put back in the copy for one run, then restored):
   `Tests  5 failed | 3 passed (8)`, the five being exactly the two "(fixz)" tests and "(r-c2 #2)", "#3", "#4".
5. `pnpm --filter "@tonightly/web^..." build` and `pnpm --filter @tonightly/web build`: pass (`✓ Compiled successfully`).
   Then in `apps/web`: `GUEST_REAL_DB_URL=.../tonightly_pguest_chk3 npx playwright test -c "app/(guest)/_e2e/real-api.playwright.config.ts"`
   (API on 5183, web on 5184, started and stopped by Playwright): pass.
   ```
   ✓   7 [phone-390] › ... › an RSVP plan (locked from the start): a guest says in, can't, and adds a name (2.7s)
   ✓  17 [desktop-1440] › ... › an RSVP plan (locked from the start): a guest says in, can't, and adds a name (2.1s)
   ✓  20 [desktop-1440] › ... › a wrong token shows the message and no plan data; starting again opens the plan (813ms)
     20 passed (56.8s)
   ```
6. Mock suite: `GUEST_E2E_PORT=5180 npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off`:
   `22 passed (18.0s)`. The page-weight test ("first load is light ...") then 4 more times at each width
   (`--repeat-each 4`): `8 passed`. So 10 of 10 passes here; I did not see fixz's one-in-five failure.
7. `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors; it included my probe file).
   `pnpm --filter @tonightly/web typecheck`: pass (`$ tsc --noEmit`, no errors).

No full suite, no CI, no GitHub Actions.

## Clean-up

- `.maincopy` removed (`git worktree remove --force .maincopy`; `git worktree list` no longer shows it); the probe
  file went with it.
- Database dropped: `select count(*) from pg_database where datname = 'tonightly_pguest_chk3'` gives `0`.
- No server of mine is running: Playwright stopped its API and web servers; 5183 and 5184 are free. Port 5180 is
  now held by a root `docker-proxy` another session started at 00:08:39, after my run ended.
- My first `pnpm install` ran in my own folder by mistake instead of the copy. It wrote only git-ignored
  `node_modules` folders; I removed them (`git clean -fdX` listed nothing else).
