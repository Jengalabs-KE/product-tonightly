Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium (attempt 2; attempt 1 ran as fable, medium)

What I did: Attempt 1 merged main (`7cf1cff0`), ported plg3g's extra guest rules into main's guest routes and removed the duplicate module, contract, test and migrations.
Attempt 2 applied option A from the brief: guest links now open group-loop plans only. All guest tests pass; 3 `linkouts` tests fail in the whole API suite, and the same 3 fail on `7cf1cff0`.

Files changed (my own edits: commits c7fca08c and 8f98d637; the merge of main is commit 99fef28e):
- Edited: `apps/api/src/modules/guests/routes.ts` (the ported rules), `packages/contracts/src/guests.ts` (rules comment only), `packages/contracts/test/contracts.test.ts` ("guest link error codes" now calls `getGuestPlan`, also checks `join_needs_approval`), `apps/api/test/guests/guest-routes.test.ts` (one line: `preset: "simple"` on `createPlan`, as the brief's decision says), `.handover/plg3g-guest.md` (the wrong line about removing guests and per-address limits).
- New: `apps/api/test/guests/guest-rules.test.ts` (18 cases, none skipped), `.handover/plg3g-fixm.md`.
- Deleted: `apps/api/src/modules/guest/{routes,card}.ts`, `packages/contracts/src/guest.ts`, `apps/api/test/contract/guest-plans.test.ts`, `supabase/migrations/20261203140000_g2_01_group_loop.sql`, `20261203140100_g2_02_holds_approvals.sql`, `20261203140200_g2_03_swap_cancel_gate.sql`. Attempt 1 recorded that each migration had the same git blob hash as main's `2026120413{0000,0100,0200}_*` file (f8117ce2, 5a0c360f, 37890827).

Wiring files touched: `apps/api/src/app.ts`, `packages/contracts/src/{index,routes,common}.ts`: set back to main's `7cf1cff0` version exactly. `link_gone`, `guest_token_invalid` and `join_needs_approval` each appear once in `common.ts`. CORS list is main's (no `x-guest-token`).

Rules ported / already on main / left as main has them:
- Ported (main lacked them):
  - join limit, 20 link joins per plan per hour, counted after the plan row lock, 429 `rate_limited`, writes nothing, no per-address join limit;
  - join on an `approval_needed` plan: 409 `join_needs_approval` ("Ask the organiser to add you."), no row;
  - a plan not on the group loop (`settings.loop` not `v2`), or of `kind` other than `plan`: 404 `link_gone` on all five routes;
  - link switched off: 404 on all five routes, token holders too;
  - a token made before `link_reset_at`, or a malformed token header (reads too): 401;
  - the plan row is locked first on join, vote, answer and name;
  - only `active` pitches are shown and votable;
  - RSVP plans take join, answer and name while locked, booking or booked; votes refused (409 `conflict`) on `rsvp` and `pick_time`;
  - an out guest can vote In only; their `mine` is null while out.
- Already on main: 404 for unknown, draft, cancelled, expired; 401 for another plan's token; 409 `plan_closed` on a locked dinner plan; `plan_full`; out and unapproved guests left out of counts; names only for a guest who is in and approved; "+1 guest".
- Left as main has them (differences from plg3g's module):
  - a garbled link code is a 400 from main's params check (plg3g: 404); the web page checks the code itself first;
  - a `happened` plan still reads (plg3g: 404);
  - option totals show only after the guest's own vote (plg3g also showed them to everyone once decided);
  - an out guest who has open-mode votes still sees totals;
  - the winner's `why` is always null (plg3g read `plan_results`);
  - first names are trimmed only (plg3g also stripped control characters);
  - the vote upsert does not set `cast_at` or `updated_at` on change;
  - event pitches' `meta` uses the place category only.

Tests run and result (attempt 2; heavy commands through the heavy gate; own database `tonightly_plg3g_fixm_a2` from `test-db.sh`, 48 migrations, dropped afterwards; no new container; no GitHub Actions):
- `apps/api`, `vitest run test/route-table.test.ts test/guests test/contract/plans-lifecycle.test.ts test/coverage.test.ts`: pass. "Test Files  6 passed (6) / Tests  49 passed (49)".
- `apps/api`, `vitest run` (whole suite): 3 failures, all in `test/contract/linkouts.test.ts`. "Test Files  1 failed | 28 passed (29) / Tests  3 failed | 324 passed (327)".
- Same file on `7cf1cff0` (detached checkout in this folder, freshly built database): the same 3 fail. "Tests  3 failed | 22 passed (25)". The cases: "4 different people on one IP ... count 4" (7, expected 6), "people who can't be made up are not capped" (21, expected 30), "25 `v` people on one IP ..." (21, expected 25).
- `packages/contracts`, `vitest run`: pass. "Test Files  2 passed (2) / Tests  12 passed (12)".
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass. Same with `lint`: pass.
- `packages/analytics`: known older failure, still there, not fixed: "missing buzz_label_shown", "1 failed | 41 passed (42)".
- `@tonightly/geo` and `@tonightly/huddle-engine` built: both Done.

Self-check against the brief:
- `git merge-base --is-ancestor 7cf1cff0 HEAD`: exit 0.
- No duplicate files: `git ls-files` for `modules/guest/`, `contracts/src/guest.ts` and `2026120314*_g2_*` prints nothing. No route mounted twice: `route-table.test.ts` passes.
- 21st join is 429, writes nothing, another plan still joins: case "21 joins on one plan ...".
- Approval-needed join is 409, no row: case "a join on an approval-needed plan ...".
- Non-loop plan, non-plan kind, link off are 404 on all five routes: cases "a plan that is not on the group loop ...", "a party's link ...", "a link switched off ...".
- Other plan's, malformed and pre-reset tokens are 401: cases under "a token opens one plan".
- Only active pitches shown and votable: case under "only active pitches".
- RSVP takes join, answer, name and refuses votes: case "an RSVP plan takes ..."; locked dinner plan refuses answers: main's "rename, a bad option and a locked plan".
- Out guest returns only with In, no `mine` while out: case "comes back by voting In only".
- Plan row locked first: `loadPlan(tx, code, true)` adds `for update of p`; it is the first statement of `joinGuestPlan` and of `asGuest` (vote, answer, name).
- Main's guest tests pass: yes, with one agreed change. `guest-routes.test.ts` has the one-line `preset: "simple"` edit from the brief's decision; `window.test.ts` and `packages/contracts/test/guests.test.ts` are unchanged.
- `git diff --stat 7cf1cff0 HEAD` (taken before this hand-over commit): only guest files, their tests, `.handover/` and `.review/`.
  ```
   .handover/plg3g-dbtest.md                 |  73 ++++++
   .handover/plg3g-fixm.md                   |  98 ++++++++
   .handover/plg3g-guest.md                  |  60 +++++
   .handover/plg3g-rev1.md                   |  34 +++
   .handover/plg3g-rev2.md                   |  54 +++++
   .review/plg3g-r1.md                       |  11 +
   .review/plg3g-r2.md                       |  59 +++++
   apps/api/src/modules/guests/routes.ts     | 116 +++++++---
   apps/api/test/guests/guest-routes.test.ts |   2 +-
   apps/api/test/guests/guest-rules.test.ts  | 356 ++++++++++++++++++++++++++++++
   packages/contracts/src/guests.ts          |  26 ++-
   packages/contracts/test/contracts.test.ts |  14 ++
   12 files changed, 861 insertions(+), 42 deletions(-)
  ```
- Hand-over finished and committed: this commit.

Known limits:
- A link to an old-style plan (not on the group loop) now shows as gone on the guest page. This is the effect of option A.
- Review round 2's three open minors are not fixed, as the brief says: (1) one person with the link can use up a plan's 20 joins an hour and later fill it to `max_members`; (2) read, write and vote class limits are keyed on the caller's address, which is the guest page's server, so all guests share one bucket; (3) an honest group of more than 20 can hit the join limit in the first hour, with a fixed 600-second retry time.
- Old test cases covering rules main already had were mostly not moved.
- The 429 and 409 messages are plg3g's wording; the `pick_time` vote refusal reuses the RSVP sentence.
- Attempt 1's slips: its first test run rebuilt the shared default database `tonightly_api_test` once (15:33 UTC, 3 Dec), and three of its test commands were `cd ... &&` chains.
- Attempt 2: pnpm's automatic install ran once before my first test command (from the local store, nothing downloaded); later commands had it switched off.

What is left or risky:
- The 3 `linkouts` failures are on main and need their own fix. I did not find the cause. Attempt 1 recorded the whole suite passing earlier on 3 Dec, so they may depend on the time of day (my runs were about 23:50 EAT); that is a guess.
- The web guest page was not changed. `apps/web/app/(guest)/_lib/guest/outcome.ts` knows only `link_gone`, `guest_token_invalid`, `plan_closed` and `bad_request`, so `join_needs_approval`, `rate_limited`, `plan_full` and `conflict` show the generic "That didn't work on our side. Try again in a moment." The page needs its own lines for these.
- "Ask the organiser to add you." names something the organiser cannot do yet (no route adds or approves a guest).
- Branch not pushed (commit only).

## Founder said
nothing
