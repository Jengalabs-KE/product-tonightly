# pguest2: check 3 (the merge-marker fix, fixm3)

Check: 3
Fixed: 1
Still open: 0
Tests: pass

Reviewer: a fresh session that did not write this code. Model: opus, effort: high.
Read: `git diff 0dabf925 103e1d4c` on `oracle/pguest2`, and the code around it. Compared with main's side
(`16c15746`) and with pguest2's checked side. `0dabf925` has parents `982d750` and `16c1574`. `982d750` is
"Merge claude/pguest2-fixm-a1-... into oracle/pguest2 (part fixm)", so `0dabf925^1` is pguest2's side.

## Verdict: the merge is resolved correctly

No marker is left. Main's code is kept. pguest2's checked rule is kept. The page, mock and fake API agree
with the merged API. The two test changes are right, and nothing was deleted or skipped. Nothing found
is a blocker or a major. The findings below are doc mismatches and later work.

## The five points

1. **No conflict marker.** `git grep -nE '^(<<<<<<<|=======|>>>>>>>)' 103e1d4c` prints nothing.

2. **Main's code survives.**
   - `resetPlanLink`: `apps/api/src/modules/plans/guests-admin.ts:116-146` is byte for byte main's
     (`git diff 16c15746 103e1d4c` does not list the file). The confirm count (`:124-131`), new code and
     `link_reset_at` (`:134`), freed claims (`:136-138`) and light-guest delete (`:144`) are all there. The
     guest side still reads `link_reset_at` (`guests/routes.ts:77`) and refuses old light tokens only
     (`:98`).
   - Name chips: `buildCard` lists unclaimed "they know" names for a visitor with no token, never on an
     approval-needed plan (`guests/routes.ts:175-183`). `claimGuestName` (`:293-313`) is main's, except
     `closed()` became `over()` (`:297`). That was needed: `closed` no longer exists. The route stays in
     the contract (`packages/contracts/src/guests.ts:137-138`, status 201).
   - Named-guest "out" refusal: `answerGuestPlan` refuses `out` from a named guest with 409 `conflict`
     (`guests/routes.ts:283-285`), before any write. Test: `guest-rules.test.ts:393-405`.
   - Main's other rules are kept too: group-loop-only `loadPlan` (`:81`), RSVP and pick-a-time vote
     refusal (`:214`), approval refusal on join (`:236`) and claim (`:299`).

3. **pguest2's checked change survives.**
   - `takesAnswers` is open or locked, booking or booked (`guests/routes.ts:62`). `takesIn` is the same set
     (`:65-66`). So a decided group-loop plan takes a late join (`:234`), in (`:217`, `what = "in"`), out
     (`:217`, `what = "answer"`), a claim (`:297`) and a name (`:317`).
   - A happened plan takes none: it is in neither set, so each of these is 409 `plan_closed` "This plan is
     over." (`over()`, `:19`). Cancelled and expired stay 404 (`:80`).
   - Votes stay closed: vote is refused unless the plan is open (`:216`, `votesClosed()`), with the happened
     check first (`:215`). No guest route writes `decided_pitch_id`.
   - Tests: `guest-rules.test.ts:257-280` (locked dinner plan), `:282-302` (RSVP through booked, then
     happened), `:417-436` (late "I'm in", vote closed, `plan_full`, 429, approval, link off).

4. **The guest web page fits the merged API.**
   - The page offers answers on the same statuses as the API: `takesAnswers` in
     `apps/web/app/(guest)/_lib/guest/present.ts:12-13` (open, or decided but not happened) gates the
     buttons and the name field in `ItsOn` (`_components/guest/GuestApp.tsx:204`, `:228-237`). A happened
     plan shows "Answers are closed." with no button. So no button is shown that the API always refuses.
   - Refusals the page can meet keep the card as it was and show an error: `run` only applies a card the
     call returned (`GuestApp.tsx:54-60`). `join_needs_approval` and `conflict` have no mapped reason, so
     the page shows the API's own message (`_lib/guest/backend.ts:94-97`). `plan_closed` also reloads the
     card (`GuestApp.tsx:40`). No false success.
   - Shapes: the join reply (201, `{ token, card }`) is read on `res.ok` (`backend.ts:84`), so 201 is
     fine. The card's new `chips` field is extra and `isGuestCard` ignores it
     (`_lib/guest/contract.ts:101-116`).
   - Mock and fake API follow the same rules: `mock.ts:29` (`takesPeople` = `takesAnswers`), `:136`
     (RSVP vote: the API's "one place" message); `_e2e/fake-api.mjs:77-92` (happened 409 `plan_closed`,
     RSVP vote 409 `conflict`, vote closed after the lock).
   - The page has no name chips and no claim call (see finding 3). This is the same on main's page, so the
     merge did not cause it.

5. **Test changes are right; nothing deleted or skipped.**
   - `guest-rules.test.ts:257` title and `:266` comment: pguest2's. The body is the rule-a test from the
     fixm resolution. Main's three lines that expected 409 on answer out and name on a locked dinner plan
     (main `guest-rules.test.ts:267-270`) are replaced by checks that they are taken (`:269-279`). That is
     the chosen rule a (spec `docs/product/04-group-decision.md:174`), not lost coverage. The vote refusal
     (`:267`) and the vote count (`:268`) stay.
   - `:271` expects 201. Right: the contract declares `status: 201` for `joinGuestPlan`
     (`packages/contracts/src/guests.ts:129-130`) and `mountRoutes` replies with `def.status`
     (`apps/api/src/lib/http.ts:160`). The 200 came in with the fixm resolution (`982d750:...:271`); it
     could not have passed there.
   - No `.skip`, `.only`, `.todo`, `xit` or `xdescribe` in the guest API tests, contract tests or guest web
     folder (`git grep` printed nothing). Main's "name chips and late joiners" tests
     (`guest-rules.test.ts:365-437`) and contract tests (`packages/contracts/test/guests.test.ts`) are all
     there.

## Check 2's clashes a to d, as merged

| | merged API | contract | tests | page, mock, fake API |
|---|---|---|---|---|
| a. decided plan that is not RSVP | late join, in, out, claim and name taken; vote 409 `plan_closed`; happened takes nothing (`guests/routes.ts:62-66`, `:213-217`, `:234`, `:297`) | `guests.ts:26-30` says the same | `guest-rules.test.ts:257-280`, `:417-436` | `present.ts:12-13`, `mock.ts:29`, `fake-api.mjs:77-92`: agree |
| b. vote on an RSVP plan | 409 `conflict` "one place" (`:214`), before the status | `guests.ts:28-30` | `guest-rules.test.ts:288`, `guest-routes.test.ts:136` | mock `:136` and fake API `:91`: agree |
| c. "out" after the lock | clears the pick at any open or decided status (`:287`); out guest's votes leave every count and `mine` is hidden (`:121-129`, `:158-160`) | `guests.ts:23-25` | `guest-rules.test.ts:272-275`, `:341-362` | the page shows what the card says: agree |
| d. approval needed | join and claim 409 `join_needs_approval`, nothing written (`:236`, `:299`); no chips (`:175`) | `guests.ts:16-19`, `:32` | `guest-rules.test.ts:104`, `:407-415`, `:433-434` | page shows the API's message (`backend.ts:94-97`): agree |

## Findings

1. [minor] `apps/api/src/modules/guests/routes.ts:28` with `:62-66`: `LATE_JOIN` is now a dead switch. `takesIn` is
   `takesAnswers || (LATE_JOIN && DECIDED)`, and `takesAnswers` already holds every decided status, so
   `takesIn` equals `takesAnswers` and setting `LATE_JOIN = false` changes nothing. The comment (`:25-26`)
   still says G3 decision D5 has no founder answer. If the answer is "late joins are for members only",
   flipping the switch would leave guest joins and claims open. The fix's hand-over names this. Fix: gate
   only new people on it (`joinGuestPlan` `:234` and `claimGuestName` `:297`, plus the chips at `:175`),
   for example `const takesNew = (p) => OPEN.includes(p.status) || (LATE_JOIN && DECIDED.includes(p.status))`;
   or remove `LATE_JOIN` and record that D5 follows the spec (04-group-decision.md:174).
2. [minor] `packages/contracts/src/guests.ts:19`: "no route lets the organiser approve a guest yet" is out of date. Line
   34 says the organiser approves guests, and `approveGuest` exists (`apps/api/src/modules/plans/guests-admin.ts:97-105`).
   The line is the same on main and on pguest2, so the fix did not cause it. Fix: say the join is refused
   because nothing tells the organiser a guest is waiting yet (the route's own comment, `guests/routes.ts:235`).
3. [minor] `apps/web/app/(guest)/_components/guest/GuestApp.tsx:69-87` (no chips, no claim call): someone the
   organiser already added by name, who opens the link on the web and taps "I'm coming", becomes a second,
   light guest, so the head count can count them twice. The API sends `chips` (`guests/routes.ts:175-183`),
   but the page ignores them. Main's page has the same gap, so this is later work, not a defect of the
   merge. Fix: show the chips to a visitor with no token and call `POST /guest/plans/:code/claim` (a new
   web action in `guest-api/[code]/[action]/route.ts`), with tests in `_tests`.
4. [low] `packages/contracts/src/guests.ts:14`: "404 on all five routes". There are six guest routes now
   (`claimGuestName`; `packages/contracts/test/guests.test.ts` checks six). The line is the same on main. Fix: "on every guest route".
5. [low] `packages/contracts/src/guests.ts:26-30`: "still takes ... in, out" reads as true for every guest, but a
   claimed name's "out" is always 409 `conflict` (`guests/routes.ts:284-285`). Line 33 ("never out")
   hints at it. Fix: add "(not from a claimed name: 409 conflict)" after "out".

Not findings: `takesIn`'s `shape` parameter (`:65`) is unused (style). A vote on a happened RSVP plan gets 409
`conflict`, not `plan_closed`, because the shape check runs first (`:214-215`). It is still refused.

Rules: the fix diff touches no workflow and no `main`. It has no secrets and no real personal data (made-up
first names only). Its commits carry no AI credit.

## What ran

All targeted, each under `timeout 900`. No CI, no full suite.

| command | result | counts |
|---|---|---|
| `pnpm install --frozen-lockfile --prefer-offline` | done; ended with the known ERR_PNPM_IGNORED_BUILDS | 1192 packages |
| `pnpm --filter @tonightly/contracts exec vitest run` | pass | 3 files, 23 tests |
| `pnpm --filter @tonightly/web exec vitest run "app/(guest)/_tests"`, first try | 2 suites could not load (`@tonightly/ui-web` and `@tonightly/fixtures` not built yet); 117 tests passed | 9 of 11 files |
| `pnpm -r --filter "@tonightly/ui-web..." --filter "@tonightly/fixtures..." run build` | done | 2 packages |
| `pnpm --filter @tonightly/web exec vitest run "app/(guest)/_tests"`, again | pass | 11 files, 126 tests |
| API guest tests (`test/guests`, `test/guest-site-ip.test.ts`, `test/contract/plans-guests.test.ts`) | not run | no test database here |

The API tests were not run: this container has Postgres 16 but no PostGIS and no pgvector, and no Docker
daemon. A database would mean building extensions from source and faking the Supabase schemas, which is
not quick. I rely on the fix's own server result: 5 files, 52 tests passed (`.handover/pguest2-fixm3.md`).
The contract and web counts match the fix's (23 and 126).

Commands used for the review: `git diff 0dabf925 103e1d4c`, `git diff 16c15746 103e1d4c`,
`git diff 982d750 103e1d4c`, `git grep -nE '^(<<<<<<<|=======|>>>>>>>)' 103e1d4c`, and a `git grep` for
skipped or focused tests.
