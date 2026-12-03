# plg3m3-build hand-over

Status: finished (code and tests written; the database contract tests are written but NOT RUN, see Test count lines)

Model: sonnet, effort: high. Attempt 1. Branch: `claude/plg3m3-build-a1-cc0tkj`.

## What I did

Repeat a plan (T15), "same as last time", the three presets, a Crew's usual day, and the weekly prompt (K23).

- **Repeat.** `createPlan` takes `repeatOfPlanId`. The caller must be an approved member of that Plan, and the Plan must be over (`happened`, `cancelled`, `expired`). A live Plan gives 409 `conflict`; a stranger or a missing Plan gives 404. What the caller sends wins; what is left out comes from the old Plan: title, occasion, Crew (only if it still exists and the caller is still in it), area, city, mode, shape, head count. With no Crew, the old members the caller may invite today come along (never guests, never someone `canInvite` refuses). `plans.repeat_of_plan_id` is stored. No votes, picks or slots are copied.
- **Last winner is not the leader.** The place that won last time is dropped from the new Plan's starting `options`, so it cannot lead. Exception: shape D (RSVP), where the host's one place is the whole Plan.
- **Same as last time.** `buildRepeatDraft(tx, planId, by)` in `repeat.ts` returns what the create screen is filled with (the `RepeatDraft` contract): old shape, mode, Crew, people, suggested picks without the winner, `lastWinnerPlaceId`. It has no route yet (see What is left).
- **Presets.** `PlanPreset` is now `simple | dinner | drinks | picked`. Dinner and Drinks set the occasion (Simple mode, shape A). `picked` is "I've picked, who's in?" (shape D). The caller's own occasion, mode and shape win. `occasion` is optional in `CreatePlanBody`, with a refine: it is needed unless the preset is Dinner or Drinks or the body repeats a Plan.
- **Usual day.** `updateCrew` takes `usualDay` (ISO weekday 1 to 7, or `null` to clear), alone or with `name`. `Crew.usualDay` is on the Crew a member reads. Setting it closes any open `weekly_prompt` timer for the Crew and makes one for 18:00 (the crew city's clock, Nairobi if none) on the evening before the usual day. `expected_version` carries the usual day the timer was made for.
- **K23.** New worker job `crew.weekly_prompt` and timer mapping `weekly_prompt -> crew.weekly_prompt` in `TIMER_JOBS`. It writes one `crew_weekly_prompt` notification per active member and sets next week's timer. It sends nothing, and sets no new timer, if the Crew is deleted, has no usual day now, or the timer was for another day.

## Files changed

- `apps/api/src/modules/plans/repeat.ts` (new): `applyPreset`, `applyRepeat`, `buildRepeatDraft`, `nextWeeklyPrompt`, `isoWeekday`, `scheduleWeeklyPrompt`, `weeklyPrompt`.
- `apps/api/src/modules/plans/routes.ts`: `createPlan` (repeat counts as a group-loop create; the older flow gets an occasion guard) and `createLoopPlan` (preset, then repeat, then `repeat_of_plan_id` in the insert).
- `apps/api/src/modules/crews/routes.ts`: `readCrew` returns `usualDay`; `updateCrew` sets it and the timer.
- `apps/api/src/worker/handlers.ts`: `crew.weekly_prompt` and `TIMER_JOBS.weekly_prompt`.
- `packages/contracts/src/plans.ts`: presets, `occasion` optional with refine, `repeatOfPlanId`, `RepeatDraft`.
- `packages/contracts/src/crews.ts`: `UsualDay`, `Crew.usualDay`, `UpdateCrewBody` (partial, needs a name or a usual day).
- Tests: `apps/api/test/contract/plans-repeat.test.ts` (new, needs the database), `apps/api/test/plans-repeat-time.test.ts` (new, no database), `packages/contracts/test/plans-repeat.test.ts` (new).

## Test count lines

Run here (no Docker or Postgres in this session; run with `TEST_DB_REUSE=1` so the global set-up does not try to build the database):

- `apps/api` `test/plans-repeat-time.test.ts`: **11 passed (11)**. K23 times (incl. a clock change in London, Nairobi's day vs UTC's, "never in the past"), `isoWeekday`, the presets.
- `apps/api` `test/route-table.test.ts test/coverage.test.ts test/plans-repeat-time.test.ts`: **22 passed (22)** (3 files).
- `packages/contracts` `vitest run`: **18 passed (18)** (3 files, 6 of them new).
- `tsc --noEmit` in `apps/api` and `packages/contracts`: clean. `eslint` on the changed folders and new test files: clean.

**Not run, needs the database:** `apps/api/test/contract/plans-repeat.test.ts` (written, type-checks, lints; not counted as passed). Its cases:
1. a repeat has `repeat_of_plan_id`, the same crew and shape, no votes, and the last winner is not the leader;
2. any member can repeat, a cancelled Plan too, and what they send wins;
3. repeat is refused on a live Plan (locked, voting, booked) and for a non-member (404);
4. a Plan with no Crew: only people the caller may invite come along;
5. "same as last time" draft: shape, Crew, picks without the winner, no votes; member only, past only;
6. shape D keeps its one place;
7. the three presets;
8. usual day: set, clear, owner only, bad values, a rename keeps the timer;
9. K23 fires at 18:00 the day before the usual day;
10. the worker tells each member once and sets next week's;
11. K23 does not fire with no usual day (none made; a stale one sends nothing and sets none), nor for an old day or a deleted Crew.

I also could not run the diff-only `pnpm turbo run lint typecheck test --filter='...[origin/main]'`: turbo's build of `huddle-engine` and `geo` fails here with "Exec format error". I built those two packages with `tsc -p tsconfig.build.json` and ran `tsc`, `eslint` and `vitest` directly per package instead. The Mac or the server with Docker should run the contract file once.

## Self-check against "Done when"

- `plans-repeat.test.ts` exists with: a repeat has `repeat_of_plan_id`, the same crew and shape, no votes, last winner not the leader (case 1). **Written, not run.**
- Same file: repeat refused on a live plan (case 3); K23 fires at 18:00 the day before the usual day (cases 9 and 10), and not with no usual day (case 11). **Written, not run.** The time rule itself is tested without the database and passes.
- This hand-over says `Status: finished` and is pushed.

## Known limits

- "The last winner is not the leader" holds at create time only. If someone later pitches that place into the repeat, it competes by votes and fit like any other. The engine's repeat-winner penalty (0.05, `lastWinnerPlaceId` in `scoring.ts`) is not wired from `repeat_of_plan_id` (needs `loop.ts` or `engine.ts`, not in my list).
- The weekly timer's target is the Crew's id. The worker sweep names the target `planId` in the job payload, so the handler reads `payload.planId` as the Crew id. `worker.ts` is not in my list.
- Presets: the plan files only say "three presets". I took the three from `docs/REAPER-2026-11-30-group-loop-and-personas.md` (Dinner, Drinks, "I've picked, who's in?"). The ids `dinner`, `drinks`, `picked` are my naming. Please confirm with Nilay.
- Notification type `crew_weekly_prompt` is the id named in `plan/G3-PARTS.md` for plg3n1's table. `oracle/plg3n1` does not list it yet (I looked on 3 Dec). The `notifications.type` column is free text, so nothing breaks, but plg3n1's "every type id the API writes is known" test must include it. Delivery and the daily limits are plg3n1's.
- `createCrew` does not take a usual day; `deleteCrew` does not close the Crew's timer (the handler ignores a deleted Crew and does not repeat).
- `crews/routes.ts` and `plans/repeat.ts` import each other (`canInvite`, `scheduleWeeklyPrompt`). It works (both are used at call time); it is a cycle if a lint rule ever forbids it.
- A repeat of a shape B or C plan needs new slots in the body (old dates are in the past), or it gets the normal "needs a time slot" 400.
- `crews` has no `deleted_at` index use in my query beyond the primary key; fine at this size.

## What is left (files outside my list)

1. **Route for "same as last time".** Add to `packages/contracts/src/routes.ts`: `repeatDraft: GET /plans/:planId/repeat`, `access: "user"`, `params: PlanParams`, `response: Pn.RepeatDraft`. Handler (in `plans/routes.ts`): `deps.db.service(user.userId, (tx) => buildRepeatDraft(tx, params.planId, user.userId))`. I did not add the handler alone because the route table would then disagree. `RepeatDraft` and `buildRepeatDraft` are ready.
2. Wire the last winner into `loop.ts` / `engine.ts` (see Known limits).
3. Show `repeatOfPlanId` in the Plan view if an app screen needs it (`read.ts`, `loop.ts`).
4. If `oracle/plg3c` merges first, rebase on it: both edit `crews/routes.ts`. I touched only `readCrew`, `updateCrew` and one import.
5. Run `apps/api/test/contract/plans-repeat.test.ts` where Docker is.

## Founder said

(nothing typed by the founder in this session)
