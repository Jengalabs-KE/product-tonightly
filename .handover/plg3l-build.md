# Hand-over: plg3l-build (attempt 1)

Status: finished

Model: sonnet, effort: high.

The code and the tests are written and pass lint and typecheck. The 9 database tests are written but were **not run** here (no Docker, no Postgres). A fresh reviewer or the integration seat must run them on a machine with the test database before this counts as proven. Three small follow-ups sit in files this part may not touch (see "What is left").

## What I did

**Full list (the swap rule).** In the open vote, a 7th place no longer bounces. `addLoopPitch` now asks `makeRoom` (new, in `plans/list.ts`), which withdraws:
1. the lowest-fit concierge pick that has no In (a concierge pick is `by_tilly` or has no suggester; an In is an In or Love vote from anyone; fit comes from the same scorer as the vote; a tie goes to the newer pick);
2. else the suggester's own oldest place (any In count, taken literally from plan/12 1.5);
3. else nothing is withdrawn and the suggester gets 409 `pool_full` with "The list is full. Ask the organiser to make room for your place." If the suggester is the organiser or co-organiser, the old plain `pool_full` message stays.

Order of checks is unchanged and runs first: member 1-place limit, duplicate place. A duplicate never withdraws anything. Simple mode (3 places), shape A/B one-place plans and the B09 flow keep their old limit. A swapped place gets status `withdrawn`. The allowance after a swap is `used = limit` (not `limit + 1`).

**A limit hiding the list.**
- `budgetHiding` counts, for each person with a cap, the places that cap alone rules out (price over cap plus the engine's 10% margin). Each person is checked as if they had a cap and nothing else, so an allergy, a diet, a faith rule or "not tonight" can never add to the count or be questioned.
- `askLimitChecks` sends the notification `plan_limit_check` (plg3n1's type id from the plan table) privately to each person whose own cap hides **more than half** the places (exactly half does not). Payload is that person's own numbers only: `{ planId, hidden, of }`. Each person is asked once per Plan. It runs after a place is added in an open-vote Plan (`addLoopPitch`) and exits at once when nobody has a cap.
- `loopView(tx, planId, viewerId?)` now returns `limitHiding: { places, of, line }`, with line "One limit is hiding 4 places". Only the organiser gets it (not a co-organiser), only in the open vote, only when more than half. It carries a count and a line: no name, no id, no amount.

## Files changed
- `apps/api/src/modules/plans/list.ts` (new)
- `apps/api/src/modules/pitches/routes.ts` (`addLoopPitch`)
- `apps/api/src/modules/plans/loop.ts` (`loopView`)
- `apps/api/test/contract/plans-list.test.ts` (new)
- `apps/api/test/contract/plans-lifecycle.test.ts` (one assertion: "the open vote: up to 6 places" used to expect `pool_full` on the organiser's 7th place; it now expects the swap and a list still at 6. This file is under `apps/api/test/**`, which the brief allows.)
- `.handover/plg3l-build.md`

## Test count lines
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/contract/plans-list.test.ts -t "pure"`: **Tests 10 passed | 9 skipped (19)**. The 10 are the rules as plain functions: swap order (6) and the budget count, including 4 of 6 hidden, exactly half, an allergy/diet/faith/not-tonight never counted, and a place with no price (4).
- `TEST_DB_REUSE=1 ... vitest run test/route-table.test.ts test/coverage.test.ts`: **Tests 11 passed (11)**.
- `pnpm --filter @tonightly/api typecheck`: clean. `pnpm --filter @tonightly/api lint`: clean.
- **Not run, needs the database (9, written):** in `plans-list.test.ts`, block "through the API": 7th place withdraws the concierge pick with no In; with none, the organiser's own oldest; else the suggester is told the list is full and nothing is removed; a duplicate withdraws nothing; Simple mode keeps 3; one cap hiding 4 of 6 asks only that person and gives the organiser the count and nobody the name (asked once); adding a place triggers the ask; a cap hiding half or less asks nobody; an allergy and a "not tonight: food" are never questioned. The changed assertion in `plans-lifecycle.test.ts` is also not run.
- `pnpm turbo run lint typecheck --filter='...[origin/main]'` could not start in this container ("Exec format error" spawning the geo build). I ran lint and typecheck of `@tonightly/api` (the only changed package) directly instead. To build the engine and geo I ran `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo build` (output is git-ignored). No GitHub Actions were run.

## Self-check against "Done when"
- A 7th place withdraws the concierge pick with no In; with none, the person's own oldest; else the organiser is asked: the rule is tested as a function (passes) and through the API (written, not run). "The organiser is asked" is, for now, the suggester being told to ask the organiser. See limits.
- One cap hiding 4 of 6 places gives the organiser the count and nobody the name: tested as a function (passes: 4 of 6, count 4) and through `loopView` (written, not run). An allergy is never questioned: tested as a function (passes) and through the API (written, not run).
- Hand-over written and pushed: yes.

## Known limits
- **The organiser is not yet notified when a place is waiting for room.** plg3n1's type table has no type for it, and the brief says not to invent one. There is a `TODO(plg3n2)` in `addLoopPitch`. Until then the suggester gets the 409 and must tell the organiser.
- **The count does not reach the app yet.** `loopView` returns it, but the Plan contract names no `limitHiding` field, so the API drops it from the response, and `readPlanView` does not pass the viewer. Both files are off limits for this part (see below).
- **No ask when a cap is set after the list is built.** `putNeeds` (`plans/routes.ts`) does not call `askLimitChecks` yet (off limits). The ask runs only when a place is added.
- Each person is asked once per Plan. If they loosen the cap and a later place hides most of the list again, they are not asked a second time.
- "Own oldest" ignores In votes, as plan/12 reads. In practice it applies to the organiser and co-organiser only, because a member who already has a place hits the 1-suggestion limit first. A pick the organiser loses this way takes its votes off the count (votes on a withdrawn place do not count).
- The check has no minimum list size: a single place that a cap rules out is "more than half". The once-per-person rule keeps that quiet.
- A 7th place gives no group notice yet (`plan_new_places` is plg3n2's).

## What is left (files this part may not touch)
1. `packages/contracts/src/plans.ts`: add to `PlanLoop` a field `limitHiding: z.object({ places: z.number().int(), of: z.number().int(), line: z.string() }).nullable().optional()`.
2. `apps/api/src/modules/plans/read.ts` (`readPlanView`): call `loopView(tx, planId, userId)` so the organiser's view carries the line.
3. `apps/api/src/modules/plans/routes.ts` (`putNeeds`, after the write): call `askLimitChecks(tx, planId)` from `plans/list.ts` so a cap set after the list is built asks too.
4. plg3n2: a type id (from plg3n1's table) and wording to tell the organiser "a place is waiting for room"; and wording for `plan_limit_check`.
5. Run the 9 database tests and the `plans-lifecycle` change on a machine with Docker.

## Founder said

(nothing; no message from the founder arrived in this session)
