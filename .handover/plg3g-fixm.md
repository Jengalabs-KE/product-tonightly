Status: started
Model and effort I ran as: sonnet (Sonnet 5.5), medium (attempt 2; attempt 1 ran as fable, medium)

What I did: Merged main (`7cf1cff0`) into this branch. Ported plg3g's extra guest rules into main's `apps/api/src/modules/guests/routes.ts`, moved their tests to `apps/api/test/guests/guest-rules.test.ts`, and deleted plg3g's duplicate module, contract file, old test and three migrations.
All of it is done and green except ONE rule, which the brief asks for in two ways that cannot both be true (see "Blocked on"). It is a one-line change either way once decided.

Files changed (my own edits, commit c7fca08c; the merge of main is commit 99fef28e):
- Edited: `apps/api/src/modules/guests/routes.ts` (the ported rules), `packages/contracts/src/guests.ts` (rules comment only), `packages/contracts/test/contracts.test.ts` (the "guest link error codes" case now calls `getGuestPlan` and also checks `join_needs_approval`), `.handover/plg3g-guest.md` (the wrong line about removing guests and per-address limits).
- New: `apps/api/test/guests/guest-rules.test.ts` (18 cases, 1 of them skipped), `.handover/plg3g-fixm.md`.
- Deleted: `apps/api/src/modules/guest/{routes,card}.ts`, `packages/contracts/src/guest.ts`, `apps/api/test/contract/guest-plans.test.ts`, `supabase/migrations/20261203140000_g2_01_group_loop.sql`, `20261203140100_g2_02_holds_approvals.sql`, `20261203140200_g2_03_swap_cancel_gate.sql`. Each migration had the same git blob hash as main's `2026120413{0000,0100,0200}_*` file (f8117ce2, 5a0c360f, 37890827) and `git diff` between each pair printed nothing.

Wiring files touched: `apps/api/src/app.ts`, `packages/contracts/src/{index,routes,common}.ts`: set back to main's `7cf1cff0` version exactly (no difference left; no ported rule needed a change there). `common.ts` already had `join_needs_approval` on main; `link_gone`, `guest_token_invalid` and `join_needs_approval` each appear once. CORS list is main's (no `x-guest-token`).

Rules ported / already on main / left as main has them:
- Ported (main lacked them):
  - join limit, 20 link joins per plan per hour, counted after the plan row lock, 429 `rate_limited`, writes nothing, no per-address join limit;
  - join on an `approval_needed` plan: 409 `join_needs_approval` ("Ask the organiser to add you."), no row; a join now always writes `join_approved = true`;
  - `kind` other than `plan`: 404 `link_gone` on all five routes;
  - link switched off (`anyone_with_link` not true): 404 on all five routes, token holders too (main let a token holder still read);
  - a token made before `link_reset_at`: 401; a malformed token header: 401 on reads too (main read it as "no token");
  - the plan row is locked first on join, vote, answer and name (`select ... for update of p` in `loadPlan(tx, code, true)`); main's lock of the guest row is kept after it;
  - only `active` pitches are shown and votable;
  - RSVP plans take join, answer and name while locked, booking or booked (`takesAnswers`); votes are refused (409 `conflict`) on `rsvp` and `pick_time`;
  - an out guest can vote In only (Maybe or Pass: 409 `conflict`); their `mine` is null while out.
- NOT ported, waiting for a decision: `settings.loop` is not `v2` gives 404. See "Blocked on".
- Already on main: 404 for unknown, draft, cancelled, expired; 401 for a token of another plan; 409 `plan_closed` on a locked dinner plan; `plan_full`; out guests and unapproved guests left out of counts; names only for a guest who is in and approved; "+1 guest".
- Left as main has them (differences from plg3g's module):
  - a garbled link code is refused by main's `GuestLinkParams` check before the handler (a 400, not plg3g's 404 `link_gone`); the web page checks the code itself first and shows "gone";
  - a plan that has `happened` still reads on main (plg3g: 404);
  - option totals show only after the guest's own vote; plg3g also showed them to everyone once decided;
  - an out guest who has open-mode votes still sees totals (their own answers are hidden);
  - the winner's `why` is always null on main (plg3g read it from `plan_results`);
  - first names: main trims only; plg3g also stripped control characters;
  - the vote upsert does not set `cast_at` or `updated_at` on change (main's SQL kept);
  - event pitches: main's `meta` uses the place category only.

Tests run and result (all through the heavy gate; my own database `tonightly_plg3g_fixm`, built with `apps/api/scripts/test-db.sh`, 48 migrations, dropped afterwards; no container started; no GitHub Actions):
- In `apps/api`, `npx vitest run` (the whole suite, final code): pass. "Test Files  29 passed (29) / Tests  326 passed | 1 skipped (327)". The one skipped is the non-loop case below. This run includes `route-table.test.ts`, `test/guests/*`, `plans-lifecycle.test.ts` and `coverage.test.ts`.
- In `apps/api`, `npx vitest run test/route-table.test.ts test/guests test/contract/plans-lifecycle.test.ts test/coverage.test.ts`: run once WITH the loop check in the code: "Test Files  1 failed | 5 passed (6) / Tests  3 failed | 46 passed (49)". The 3 failures were main's three cases in `guest-routes.test.ts`, each 404 `link_gone` on its first guest call. I did not re-run this exact command after taking the check out; the whole-suite run above covers the same files.
- Trial, not committed: with the loop check in and one line of main's `guest-routes.test.ts` changed (`preset: "simple"` added to `createPlan`), `npx vitest run test/guests`: "Test Files  3 passed (3) / Tests  21 passed (21)". I then restored main's file with `git checkout 7cf1cff0 -- ...`.
- In `packages/contracts`, `npx vitest run`: pass. "Test Files  2 passed (2) / Tests  12 passed (12)".
- `pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass. Same with `lint`: pass.
- `pnpm install --frozen-lockfile` (ends with the usual `ERR_PNPM_IGNORED_BUILDS`), then `@tonightly/geo` and `@tonightly/huddle-engine` built: both Done.
- Known older failure, checked again on the merged tree, not fixed: `@tonightly/analytics` "missing buzz_label_shown", 1 failed, 41 passed.

Self-check against the brief:
- `git merge-base --is-ancestor 7cf1cff0 HEAD`: succeeds (exit 0).
- No `modules/guest/`, `contracts/src/guest.ts` or `2026120314*_g2_*` file: `git ls-files` for those paths prints nothing. No route mounted twice: `route-table.test.ts` passes.
- 21st join is 429 and writes nothing; another plan still takes a join: case "21 joins on one plan ...". Passes.
- Join on an approval-needed plan is 409 `join_needs_approval`, no row: case "a join on an approval-needed plan ...". Passes.
- Non-plan kind and link switched off are 404 on all five routes: cases "a party's link is not a plan link" and "a link switched off refuses every call". Pass. **Non-loop plan: NOT MET.** The case is written and skipped (`it.skip`); it passed when the check was in.
- A token of another plan, a malformed one and one older than a link reset are 401: three cases under "a token opens one plan". Pass.
- Only active pitches are shown and votable: new case under "only active pitches" (withdrawn, replaced, another plan's, unknown). Passes.
- RSVP plan takes join, answer and name while decided and refuses votes: case "an RSVP plan takes join, answer and name while decided". A locked dinner plan refuses answers: main's "rename, a bad option and a locked plan" and my "a locked dinner plan still reads". Pass.
- An out guest returns only with In and sees no `mine` while out: case "comes back by voting In only". Passes.
- A change locks the plan row first: read in code. `loadPlan(tx, code, true)` adds `for update of p`; it is the first statement of `joinGuestPlan` and of `asGuest`, which vote, answer and name all call first.
- Main's guest tests pass unchanged: `test/guests/guest-routes.test.ts` and `window.test.ts` are byte-equal to `7cf1cff0` and pass; `packages/contracts/test/guests.test.ts` unchanged, passes.
- `git diff --stat 7cf1cff0 HEAD`:
  ```
   .handover/plg3g-dbtest.md                 |  73 ++++++
   .handover/plg3g-fixm.md                   |   5 +
   .handover/plg3g-guest.md                  |  60 +++++
   .handover/plg3g-rev1.md                   |  34 +++
   .handover/plg3g-rev2.md                   |  54 +++++
   .review/plg3g-r1.md                       |  11 +
   .review/plg3g-r2.md                       |  59 +++++
   apps/api/src/modules/guests/routes.ts     | 120 +++++++---
   apps/api/test/guests/guest-rules.test.ts  | 358 ++++++++++++++++++++++++++++++
   packages/contracts/src/guests.ts          |  25 ++-
   packages/contracts/test/contracts.test.ts |  14 ++
   11 files changed, 772 insertions(+), 41 deletions(-)
  ```
  Only guest files, their tests, `.handover/` and `.review/`. Nothing else: plg3g's other work (plans, pitches, votes) is already on main in the same form.
- Hand-over status: blocked, not finished, because of the one line above.

Known limits:
- Review round 2's three open minors are not fixed, as the brief says: (1) one person with the link can use up a plan's 20 joins an hour and lock friends out, and later fill it to `max_members`; (2) the read, write and vote class limits are keyed on the caller's address, which is the guest page's server for every guest, so all guests share one bucket; (3) an honest group of more than 20 can hit the join limit in the first hour, with a fixed 600-second retry time.
- Tests from the old file that covered rules main already had (card shape and no phone numbers, totals after voting, open-mode votes, names, a member who is out, "+1 guest", garbled codes) were not moved, except a held-guest case, a full-plan case and one out-guest counting case I kept as cover for the code I changed.
- The 429 and both 409 messages are plg3g's wording; the `pick_time` vote refusal reuses the RSVP sentence ("This plan has one place: just say you're in.").
- Two slips in how I worked, no harm found: my first test run did not set `TEST_DB_REUSE=1`, so vitest's own set-up rebuilt the shared default database `tonightly_api_test` once (from this tree's 48 migrations, the same set as main); a session using that database at 15:33 UTC on 3 Dec would have lost its rows. And three of my test commands were `cd <folder> && ...` chains rather than one plain command.

What is left or risky:
- The web guest page was not changed. `apps/web/app/(guest)/_lib/guest/outcome.ts` knows only `link_gone`, `guest_token_invalid`, `plan_closed` and `bad_request`. So `join_needs_approval` (409), `rate_limited` (429), `plan_full` (409) and `conflict` (409: a vote on an RSVP or pick-a-time plan, or Maybe/Pass from an out guest) all fall through `backend.ts` to "unavailable": the guest reads "That didn't work on our side. Try again in a moment." A guest on an approval-needed plan gets that message on every try. The page needs its own lines for these four.
- The message "Ask the organiser to add you." names something the organiser cannot do yet (no route adds or approves a guest).
- Branch not pushed (the brief says commit only).

Blocked on (only if blocked): the brief asks for two things that cannot both hold.
- Step 2.3 and "Done when": a plan whose `settings.loop` is not `v2` is 404 on all five routes.
- Step 2.6 and "Done when": main's guest tests pass unchanged.
- The clash: main's `apps/api/test/guests/guest-routes.test.ts` makes its plans with `createPlan({ occasion, planDate, proposedWindow })`, with no `preset`, `mode`, `shape` or `options`. `apps/api/src/modules/plans/routes.ts:96` makes that an old-style plan with no `settings.loop`. With the loop check in, all three of main's cases fail with 404 on their first guest call (I ran it: 3 failed).
- Where I left it: main's tests win for now. The loop check is NOT in the code, its test is skipped, and the code and contract comments say it is an open point. Everything else is green.
- Pick one:
  - A (my recommendation; review 1 asked for this check and review 2 confirmed it): put the check in and let me add `preset: "simple"` to the one `createPlan` line in main's `guest-routes.test.ts`. I ran exactly this as a trial: 21 of 21 guest tests pass. Three small edits: `p.settings.loop !== "v2"` in `loadPlan`, un-skip the case, the one test line. Effect for users: a link to an old-style plan shows "This link has expired" on the guest page.
  - B: leave the check out. Old-style plans stay open to guests on these routes, as on main today. I delete the skipped case and the open-point comments, and the "Done when" line for non-loop plans is dropped.
- I am waiting in this session for the answer.

## Founder said
nothing
