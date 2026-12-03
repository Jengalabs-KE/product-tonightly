# pguest2: check 2 (the fix of round 2's major)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Reviewer: a fresh session that did not write this code. Model: opus, effort: high.
Read: `git diff 7470c1d1..origin/oracle/pguest2` (tip c23460c2, code commit aca34a6a) and the code around it.

## Verdict: the major is fixed

Round 2's finding 1: a friend who opened an RSVP link read "Answers are closed" with no button.
On this branch an RSVP plan made through the real create route now takes a join, in, out and a name,
end to end:

- **API.** `createLoopPlan` sets `settings.loop = "v2"` and locks an RSVP plan at once
  (`apps/api/src/modules/plans/routes.ts:545`, `:562`). `joinGuestPlan` lets a join through on an open
  plan, or on a group-loop plan that is `locked`, `booking` or `booked`
  (`apps/api/src/modules/guests/routes.ts:181`). That is the members' rule in `joinPlan`
  (`plans/routes.ts:299`). `asGuest` now refuses only a happened plan (`guests/routes.ts:162`);
  draft, cancelled and expired were already 404 in `loadPlan`. So in, out and a name work after the
  lock, as in members' `setMyState`.
- **Votes stay closed.** `voteGuestPlan` refuses unless the plan is open and not RSVP
  (`guests/routes.ts:200`). No guest route changes the decided place.
- **Page.** `takesAnswers` (`apps/web/app/(guest)/_lib/guest/present.ts:12`) is true for open plans and
  for locked, booking and booked ones. So "You're invited." and "It's on." show "I'm coming".
- **Mock and stand-in.** The mock's `RSVPNIGHT` is back to `locked`. The fake API has a locked RSVP plan
  (`REALRSVP01`). Browser tests tap "I'm coming" on both and check the calls (`POST /join`, `PUT /answer`).
- **The tests catch the bug.** I put back the pre-fix `guests/routes.ts` (from 7470c1d1) without
  committing it and ran `test/guests/guest-routes.test.ts`: `Tests  7 failed | 2 passed (9)`, including
  "a new guest joins a locked RSVP plan". With the fix: all pass. The API test makes the plan through
  `createPlan` with `shape: "rsvp"` and checks that it comes back `locked`. It does not use a state set by SQL.

The wider rule opens nothing it should not. I checked each case in the code, and the API tests cover them:
- a vote after the lock: 409 every time, and on an RSVP plan always. The decided place does not change.
- a join on a full plan: still `plan_full`. Members plus guests are counted under the plan row lock.
- a join with the link switched off: 404 `link_gone`, checked before the status.
- cancelled or expired: 404. Happened: 409 on join, answer and name.
- no token or a wrong token: 401, checked before the status.
- approval needed: a late joiner is stored with `join_approved = false` and is not counted. Before the
  fix this already happened on open plans. See finding 4.

## Findings (new, or widened by the fix)

1. [minor] `apps/web/app/(guest)/_lib/guest/present.ts:12` with `apps/api/src/modules/guests/routes.ts:181`:
   **This is the builder's named gap.** Today the web and mobile "new plan" screens make plans that are not
   group-loop (`NewPlan.tsx` sends no mode, shape or options), and those plans have the link on
   (`anyone_with_link: true`). Once such a plan is decided, a friend who has not joined still sees
   "I'm coming". Tapping it gets a 409, and the page shows "This plan is locked, so votes are closed."
   Before the fix the page said "Answers are closed" and showed no button.
   The outcome is right: the friend is not added, which is the members' rule. But the button cannot
   work, and the reason shown is wrong. The fake API (`fake-api.mjs` `takesPeople`) has no group-loop
   flag, so no test covers this case.
   **Severity: minor.** It is a confusing message, and nothing is written. **It does not leave the major
   open:** every RSVP plan is a group-loop plan. Main's newer rule (e3e848f4) makes every plan that is
   not group-loop a 404 on the guest routes. A merge that keeps main's `loadPlan` removes this case completely.
   Fix: keep main's group-loop-only `loadPlan` in the merge. Or add `lateJoin` to the card and show the
   buttons only when `card.you || card.lateJoin`.
2. [minor] `apps/web/app/(guest)/_lib/guest/outcome.ts:14` and `backend.ts:87`: every `plan_closed` reaches
   the guest as "This plan is locked, so votes are closed.". The page replaces the API's message with its own.
   So the fix's three new messages ("already decided. Ask the organiser.", "This plan is over.",
   "Votes are closed.") never reach the guest. A refused late join (finding 1) and a happened plan both
   read "votes are closed". The Playwright test `guest-real.spec.ts` "a happened plan..." pins this wording.
   Fix: show the API's message for `plan_closed`, or split the reasons.
3. [minor] **Merging with main needs a decision first.** `git merge-tree --write-tree origin/main
   origin/oracle/pguest2` gives CONFLICT (content) in `apps/api/src/modules/guests/routes.ts` and
   `packages/contracts/src/guests.ts`. The other files merge cleanly, including
   `apps/api/test/guests/guest-routes.test.ts`. The two sides' rules contradict each other:
   a. **Decided plans that are not RSVP.** Main makes them read-only for guests: join, answer and name all
      get 409. Main's test asserts this (`test/guests/guest-rules.test.ts:257`, "a locked dinner plan ...
      refuses join, vote, answer and name"). The branch takes a late join, in, out and a name
      (`guest-routes.test.ts`, "a locked plan: a late join, answers and a name are taken"). Both
      tests come through the merge, and they cannot both pass.
      The branch's rule matches the spec (04-group-decision.md:174: "Members can still tap Can't make it.
      A late joiner lands on the card: one tap in") and the members' routes. Main's rule does not.
      If the merge keeps main's API rule, the branch's page still offers "I'm coming" and "I can't make it"
      on every decided pick-a-place plan, and the API refuses them. That would be a major.
   b. **A vote on an RSVP plan.** Main answers 409 `conflict` ("This plan has one place: just say you're
      in."). The branch, its mock and its fake API answer 409 `plan_closed`.
   c. **"Out" after the lock.** Main always clears the pick and hides `mine` while the guest is out
      (`guest-rules.test.ts:308`, `:334`). The branch keeps the vote rows after the lock and shows the pick
      again on "in". The contract comments on the two sides say opposite things.
   d. **Approval needed.** Main refuses a guest's join (409 `join_needs_approval`). The branch stores a
      guest that no route can approve (finding 4).
   Both sides agree on the round-2 major. An RSVP plan takes a join, in or out and a name while locked,
   booking or booked, and a happened plan takes none. So whichever side wins, the merge does not reopen
   the major.
   Fix: before the merge, pick one rule for a. to d. (I suggest the branch's a., which follows the spec,
   and main's b. to d. plus its group-loop-only `loadPlan`). Then make the page, mock, fake API, both
   test files and the contract comment match it.
4. [minor] `apps/api/src/modules/guests/routes.ts:188`: on a plan that needs approval, a guest who joins is
   stored with `join_approved = false`. The organiser is not told, and no route lets the organiser approve a
   guest, so that guest is never counted. This was already the case on open plans; the fix extends it to
   decided group-loop plans. Fix: take main's 409 `join_needs_approval`.
5. [low] `.handover/pguest2-fix2.md:2` names the model with its vendor's id. The spirit of rule 8
   (decision 146) is to keep the vendor's name out of the repo. Fix: write the model family and effort only.

The builder's other "left or risky" items: a guest's "can't" writes nothing to `plan_availability`.
That was already so before the fix, and the guest routes never wrote there (low, not a finding). Round 2's
findings 2 to 6 are out of scope here.

Rules: the diff touches no `main`, no workflow (`.github` unchanged), no secrets, no real personal data
(made-up first names only), and no hard-coded paths. The commits are by `jenga-cloud` and carry no AI credit.

## What ran (all targeted; no CI)

- `pnpm install --frozen-lockfile --prefer-offline`: done, ended with the known ERR_PNPM_IGNORED_BUILDS.
  The workspace dependencies of the API and web were built with `pnpm -r --filter=...^... run build`
  (`turbo` could not start a child process here).
- API database: a local Postgres 16 on port 54422, outside the repo, with database `tonightly_api_test`,
  PostGIS 3.4.2, pgvector 0.8.0 built from source, and stand-ins for the `auth`, `realtime`, `storage`
  and `vault` schemas and the Supabase roles. All 48 `supabase/migrations` files applied.
- `TEST_DATABASE_URL=... TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/guests test/guest-site-ip.test.ts test/contract/plans.test.ts`:
  pass. `Test Files  4 passed (4)`, `Tests  25 passed (25)`.
- The same guest-routes file with the pre-fix route code: `Tests  7 failed | 2 passed (9)`. This shows the tests check the fix.
- `pnpm --filter @tonightly/web test`: pass. `Test Files  21 passed (21)`, `Tests  235 passed (235)`.
- `pnpm --filter @tonightly/web build`: pass.
- `PW_CHROMIUM=/opt/pw-browsers/chromium pnpm --filter @tonightly/web exec playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off`:
  pass. `44 passed (18.6s)`. It used ports 5186 to 5188, and Playwright stopped its servers itself.

These match the builder's counts (API 25, web 235, Playwright 44).
