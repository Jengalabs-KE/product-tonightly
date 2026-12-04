# Review: plplace, targeted check 2 (fix3)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

## The major of round 2: fixed

What was wrong: with no `openAt`, both callers took the 30 best places by quality, taste and distance,
and the engine then dropped the closed ones. When the 30 best were closed, the answer was "nothing"
although open places existed further down.

What fix3 does: both callers now search twice and merge the results by id before the engine scores
them. `searchOpenFirst` (apps/api/src/modules/ask/suggest.ts:25-29) runs `ranking.search` once with
`openAt` (places known to be open at the window's start, however far down they rank) and once
without it (this keeps places with unknown hours). It is used by:
- "Let Tilly pick" (apps/api/src/modules/plans/tilly-pick.ts:137-142);
- Tilly picks for a Plan (suggest.ts:41-46);
- the wider search (suggest.ts:59).

The widening count runs on the merged list (suggest.ts:58).

Evidence:
- Test "offers an open place ranked below 31 closed ones" (tilly-unknown-hours.test.ts:95) and test
  "has an open place ranked below 31 closed ones as an eligible candidate" (tilly-unknown-hours.test.ts:126).
  Both pass with the fix. Both fail with `suggest.ts` and `tilly-pick.ts` restored from c5165dbe:
  `Tests  2 failed | 5 passed (7)`. "Let Tilly pick" answered "expected a proposal, got nothing".
  Tilly picks had no candidate for the open place ("expected undefined to match object").
- A temporary test (not committed) shows that an open place behind 31 closed ones is now offered.
  With an extra place of unknown hours behind them, the open place is still the one chosen.

## Answers to "Look for"

### 1. The time each search uses
- **Let Tilly pick:** `openAt` is `req.proposedWindow.start` (tilly-pick.ts:141). The dry-run Plan is
  made from the same request, so the engine scores the same window. They match.
- **Tilly picks and the wider search:** `openAt` is `aStart` when both `aStart` and `aEnd` are set,
  else `wStart` when both `wStart` and `wEnd` are set, else none (suggest.ts:40). This is the same rule
  the engine uses to choose its window: `agreedWindow` needs both ends, otherwise it uses
  `suggestedWindow` (apps/api/src/modules/plans/engine.ts:112, :119). They match.
- **Only a start or only an end set:** this cannot happen through the API. `proposedWindow` is a
  required `TimeRange` with both ends on create and on update (packages/contracts/src/plans.ts:190,
  :246; packages/contracts/src/common.ts:12). If such a row did exist, `openAt` would be undefined.
  Both searches would then be the same and the result would be fix2's behaviour, which is no worse
  than before. No finding.
- **What `openAt` checks:** only the window's start, from the start to 60 minutes later
  (`open_for` defaults to 60: supabase/migrations/20261201120100_b25_02_search.sql:522, :662). This is
  finding 1.

### 2. Unknown hours, closed places, and the other filters
- Places with unknown hours are still kept and flagged, because the plain search still runs. Tests
  "offers a place with unknown hours in the chosen area, flagged" and "offers a place with unknown
  hours in the Plan's area, flagged, and never a closed one" both pass.
- Known-closed places are never offered. The engine checks the whole window, and `choosePicks` skips
  any candidate that is not eligible. Test "does not offer a place known to be closed at the window"
  passes.
- `searchOpenFirst` spreads the request, so both searches carry the same `planId` (members' hard
  limits), `kinds: ["place"]`, `areaIds` and `limit: 30`. Only `filters.openAt` is added.
- The `live` area check in tilly-pick.ts (`area_id = req.areaId`) is unchanged.

### 3. Merge order and size
Nothing cuts off the merged list:
- `scoreAll` scores every pitch it is given (`pooledPlaceIds` only removes duplicates).
- `choosePicks` sorts by the engine's score and takes up to 3 eligible places (or 1 for "Let Tilly
  pick").
- `savePicks` and the dry run take no slice and apply no cap.

So order inside the merged list does not matter. When the same id is in both searches, the `Map`
keeps the first position with the second row's `display`. Both rows come from the same
`ranking.place_display`, so they are identical. The new no-duplicate-id assertions pass.

### 4. The two limits the builder states
Both limits were reproduced with a temporary test on a fresh database (not committed).

**Limit 1 (`openAt` covers only the start): minor, a separate finding. It does not leave the major
open.**

Reproduced: 31 places open 10:00-21:00 and one open 10:00-23:30 about 20 km out, with a window of
19:30-22:00. "Let Tilly pick" answers `nothing`.

Why minor:
- To get a wrong answer, every one of up to 60 merged rows (more after widening) must fail.
- Every row from the `openAt` search is already open at the start. It fails only if it closes inside
  the window.
- The case the major named (the best places closed at the start of a late or early window) is now
  handled.
- This limit is not new. The code before fix2 used the same start-plus-60 check.

The builder says closing it needs a migration. That is wrong. `ranking.search` already takes
`open_for_min` (b25_02_search.sql:522, clamped to 1-1440), and the client passes `openForMin`
through (packages/ranking/src/client.ts:155). In the same temporary test, a search with
`openAt: start, openForMin: 150` returned the place open all through. The start-only search did not
return it.

**Limit 2 (unknown hours below the top 30 of the plain search): minor, a separate finding.**

Reproduced: 31 closed places and one with unknown hours ranked lower. "Let Tilly pick" answers
`nothing`. With one known-open place added to the same set, that place is offered.

Why minor: the answer is wrong only when the searched set holds no known-open place that fits the
whole window. It then has to have 30 or more known-closed places ranked above the unknown one.

Closing it does need either a search option that keeps unknown hours and drops known-closed places
(a migration), or paging the plain search with `offset`.

### 5. Tests without the fix
Shown under the major above: the two new tests fail without the fix and pass with it. The source
files were put back with `git checkout HEAD`, and `git status` is clean. Neither state was committed.

### 6. The hand-over's counts
Every count matches, each on a freshly built database here:
- Ask config: `5 passed (5)`, `59 passed (59)`. This is round 2's 57 plus the 2 new tests.
- `plans-lifecycle`: `22 passed (22)`.
- Scenarios: `27 passed | 15 expected fail (42)`.
- Without the fix: `2 failed | 5 passed (7)`.

One claim does not match: the hand-over's "What is left" says both limits need a migration. That is
true only for limit 2 (see finding 1).

## Findings

1. [minor] apps/api/src/modules/ask/suggest.ts:26. The `openAt` search checks only the first 60
   minutes of the window. When 30 or more higher-ranked places are open at the start but close
   before the end, they can hide a place that is open all through, and both callers answer
   "nothing". Reproduced with 31 places open 10:00-21:00, one open 10:00-23:30, and a window of
   19:30-22:00. Not brought by fix3 (the code before fix2 had the same check). Suggested fix, no
   migration: give `searchOpenFirst` the whole window and pass `openForMin` equal to the window's
   length in minutes, next to `openAt`. Then update the hand-over's claim that this needs a
   migration. Add a test with the reproduction above.
2. [minor] apps/api/src/modules/ask/suggest.ts:27. A place with unknown hours ranked below the top 30
   of the plain search is never seen. If the searched set has no known-open place that fits the
   window, both callers answer "nothing" although a flagged place exists. Reproduced with 31 closed
   places and one with unknown hours, which gave `nothing`. Suggested fix: a search option that
   keeps unknown hours and drops known-closed places (a migration on `ranking.search` plus the option
   in packages/ranking/src/client.ts), or page the plain search with `offset` until enough places are
   not known to be closed.
3. [low] apps/api/src/modules/ask/suggest.ts:25. When `openAt` is undefined, `searchOpenFirst` runs
   the same search twice. This cannot happen through the API today. Suggested fix: skip the first
   search when there is no `openAt`.

## Tests run
These ran on this branch (oracle/plplace at 72826aeb) from `apps/api`, each under `timeout 900`, each
on its own freshly built database (`TEST_DB_FROM_TEMPLATE=1`, its own `TEST_DB_NAME` and
`TEST_DATABASE_URL`). The runs took about 75 seconds in all.
- `npx vitest run --config src/modules/ask/vitest.config.ts`: `Test Files  5 passed (5)`,
  `Tests  59 passed (59)`.
- `npx vitest run test/contract/plans-lifecycle.test.ts`: `Test Files  1 passed (1)`,
  `Tests  22 passed (22)`.
- `npx vitest run test/scenarios`: `Test Files  7 passed (7)`,
  `Tests  27 passed | 15 expected fail (42)`.
- Without the fix (`suggest.ts` and `tilly-pick.ts` from c5165dbe), the `tilly-unknown-hours` run
  gave `Tests  2 failed | 5 passed (7)`. Only the two new tests failed.
- A temporary test for the two limits and for `openForMin`, not committed and since deleted:
  `3 passed (3)`. Its results are given above.

No GitHub Actions were used, and the full suite was never run.
