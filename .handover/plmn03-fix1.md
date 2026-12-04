# plmn03-fix1 hand-over

Status: finished
Model: sonnet, effort: medium

## What I did
Checked each finding against `main`; all seven were still true. Fixed six; one needs another part.

1. Live repeat id (409): `livePlanId` goes only to members of the live Plan. Others get a plain 409.
2. Only-last-winner `options`: now a 400 ("Pick at least one place other than the one that won last time").
3. Shape D one tap: the draft suggests the host's one place (if still live). A repeat with no `options` uses it.
4. NOT DONE: the engine's `lastWinnerPlaceId` penalty is not fed from `repeat_of_plan_id`. It needs `loop.ts`/`engine.ts`, outside this part's list. Follow-up part.
5. K23 payload now has `lastPlanId`: the Crew's latest finished Plan (or null). The app can open "repeat it" from it.
6. Late sweep: if the sweeping timer is 6 or more hours past its 18:00 due time (the usual day has begun), nothing is sent and next week's timer is still set.
7. Typed client: `ApiCallError` has an optional `issues`; the client passes `e.issues`. (The brief said this file was outside the list; it is listed under Needs, so I changed it.)

## Files changed
- apps/api/src/modules/plans/repeat.ts
- packages/contracts/src/client.ts
- tests/unit/plmn03-fix1.test.ts (new)
- .handover/plmn03-fix1.md

## Tests run
- `pnpm exec vitest run unit/plmn03-fix1.test.ts` (in tests/): Test Files 1 passed (1), Tests 7 passed (7)
- contracts `tsc --noEmit`: clean
- api `tsc --noEmit`: no errors in `plans/repeat.ts`. The package has many existing errors from workspace packages not built here (`@tonightly/huddle-engine`, `@tonightly/geo`); not mine.
- NOT run: `apps/api/test/contract/plans-repeat.test.ts` (needs a database; and that file is outside this part's list).

## Self-check
- Each fix has a test, except #4 (not done). Tests use a fake transaction that matches SQL text, so they prove the logic, not the real SQL.
- No migration, no workflow change, no file outside the list.

## Known limits
- The real SQL of the new queries (live-member check, last finished Plan, late check, shape D place) has not run against Postgres.
- The late check reads the latest `weekly_prompt` timer closed as `queued`. If no such timer exists (a direct call), it sends as before.
- The existing DB test `plans-repeat.test.ts` was not updated; it should be re-run on the server, and could add DB cases for the 400 and the shape D no-options repeat.

## What is left or risky
- Finding 4 (engine penalty from `repeat_of_plan_id`): follow-up part in `loop.ts`/`engine.ts`.
- Run the plans-repeat DB test on the server where Docker is.

## Blocked on
Nothing.

## Founder said
(nothing typed in this session)
