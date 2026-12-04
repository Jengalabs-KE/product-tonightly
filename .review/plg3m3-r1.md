Round: 1
Findings: 14
Blockers: 0
Majors: 0

Part: plg3m3 (repeat a plan, "same as last time", presets, the weekly prompt K23). A fresh review session; it did not write this code. Reviewed `git diff origin/main...origin/oracle/plg3m3` (tip e35c3567, merge base 77790df9) against `plan/G3-PARTS.md` section 14 (on `oracle/g3split`), `plan/12-group-loop-build-out.md` (T15, K23, row 689), the build, fix1 and rev1 hand-overs, and the earlier report (commit 4dea3b8a, read with `git log -p -- .review/plg3m3-r1.md` before this file was overwritten).

## Was round 1 earned (decision 144 (6))

- "Done when" with a test per edge case: yes. The build hand-over lists 11 cases, fix1 adds 5, and all of them are in `apps/api/test/contract/plans-repeat.test.ts`.
- The builder ran the tests and lint and pasted the output: partly. Both builders pasted counts for the tests that run without a database. Neither ran the contract file; both said NOT RUN, gave the reason and did not count it as passed.
- Self-check with known limits: yes, in both hand-overs.

The missing item was the contract test run. This session ran it on the branch tip and all 16 tests pass (see Tests). Nothing is left for a builder to do on that item, so it is not counted as an open major. If the orchestrator reads decision 144 (6) strictly, it can count this one item as a major instead.

## Old majors

1. The contract tests had never run: **fixed** (this session). The Docker daemon started here, so I started the local Supabase stack with `scripts/db-start.sh` and built `tonightly_api_test` with `TEST_DB_FROM_TEMPLATE=1 bash apps/api/scripts/test-db.sh`. Then `timeout 900 pnpm --filter @tonightly/api exec vitest run test/contract/plans-repeat.test.ts` printed "Test Files 1 passed (1) / Tests 16 passed (16)". A second full run passed again, and a third run of the same-time test alone passed.
2. No route for "same as last time": **fixed**. `packages/contracts/src/routes.ts:158` adds `repeatDraft` (GET /plans/:planId/repeat; access user, limit read, response RepeatDraft). The handler at `apps/api/src/modules/plans/routes.ts:160` calls `buildRepeatDraft` for the caller. These tests pass: `route-table.test.ts:34` and the contract test "the route GET /plans/:planId/repeat" (a member and a friend get the draft, a stranger and an unknown id get 404, a live Plan gets 409).
3. Two repeats of the same Plan at once: **fixed**. These checks hold:
   - `repeat.ts:133` takes `for update of p` only on the create path (`repeat.ts:225`, `lock: true`).
   - `createLoopPlan` runs `applyRepeat` and the insert in one `deps.db.service` transaction (`routes.ts:528`, insert at `:557`), so the lock holds until the new row commits.
   - `lib/db.ts` sets no isolation level, so transactions run at READ COMMITTED. After the wait, the next statement (`repeat.ts:139`) takes a fresh snapshot and sees the repeat that the other call committed.
   - `plans.status` is `text` (`schema_v0.sql:137`). postgres.js sends the JS array as an untyped parameter, and Postgres reads it as `text[]`. The 409 cases in the contract file exercise this SQL.
   - Tests pass: a second repeat gets 409 with `livePlanId`; two members at the same time give 1 success, 1 409 and 1 row; after the repeat ends as happened, cancelled or expired, the Plan can be repeated again.

## Old minors and lows (rev1, items 4 to 13)

- 4 to 9 still hold, and minor is still the right severity: findings 4 to 9 below.
- 10 no longer holds. `crew_weekly_prompt` is now in plg3n1's list (`packages/contracts/src/notify.ts:40` and `services/notify/src/catalogue.ts:139` on `oracle/plg3n1`, dabbf950). plg3n1 also reads the Crew from `payload.crewId` (`services/notify/src/facts.ts:157`), which is what plg3m3 writes (`repeat.ts:285`).
- 11 to 13 still hold: findings 12 to 14.

## Findings

1. [minor] packages/contracts/src/client.ts:69 The typed client drops `issues`: `ApiCallError` has no field for them. So an app that uses the client cannot read `livePlanId` from the 409, and cannot open the live repeat as fix1 intended. The member still finds the plan in their list if they were invited, so this is a dead end, not a wrong result. Fix: add an optional `issues` to `ApiCallError` and pass `e.issues` here. This needs a file outside this part's list.
2. [minor] apps/api/src/modules/plans/repeat.ts:143 The 409 gives the live repeat's id to anyone who was in the old Plan, even someone not in the live repeat. Examples: they left the Crew, or the repeater left them out of a repeat with no Crew. They learn that the group went again without them, and they cannot repeat the old Plan themselves until that one ends. The same happens on the draft route. Fix: give `livePlanId` only to members of the live Plan. Others get a plain 409, or are allowed their own repeat.
3. [minor] apps/api/src/modules/plans/routes.ts:528 Main has moved. `git merge-tree origin/main origin/oracle/plg3m3` reports a content conflict in this file. plg3d (on main) exports `createLoopPlan(tx, userId, body, concierge?)`, adds `tillyPickHandlers` and changes the same insert. Merged correctly, the two parts fit: `TillyPickBody` has no `repeatOfPlanId`, and the type of `tilly-pick.ts` still matches. Fix: merge main, keep both changes, and run the concierge check after `applyRepeat`/`applyPreset` on the resolved `shape`. The insert must keep both `id` and `repeat_of_plan_id`. The other three overlapping files merge cleanly.
4. [minor] apps/api/src/modules/plans/routes.ts:528 (rev1 4) When a body has both a preset and a repeat, the preset's mode and shape beat the old Plan's, because the preset is applied first. Fix: apply the repeat first, or let the preset fill only what is still empty.
5. [minor] apps/api/src/modules/plans/repeat.ts:243 (rev1 5) If the caller's `options` hold only the last winner, the code drops them without a word, and the Plan starts with no places. Fix: return a plain 400, or say in the response that the place was left out.
6. [minor] apps/api/src/modules/plans/repeat.ts:185 (rev1 6) A shape D Plan cannot be repeated in one tap. The draft suggests no place, and a body without `options` gets 400. The contract test always sends `options`. Fix: for shape D, suggest the one place and use it when `options` is missing.
7. [minor] apps/api/src/modules/plans/repeat.ts:240 (rev1 7) "The last winner is not the leader" holds only when the Plan is created. If a member pitches the old winner later, it can lead, because the engine's `lastWinnerPlaceId` penalty is not fed from `repeat_of_plan_id`. Fix: a follow-up part in `loop.ts`/`engine.ts`.
8. [minor] apps/api/src/modules/plans/repeat.ts:285 (rev1 8) The K23 payload has no Plan to repeat. plg3n1's deep link is `tonightly://crew/<id>/new-plan`, and `listPlans` cannot filter by Crew. So the app must find the Crew's last finished Plan on its own. Fix: add the latest finished Plan's id to the payload, or name the route the app uses.
9. [minor] apps/api/src/modules/plans/repeat.ts:278 (rev1 9) If the worker sweeps the timer late, the prompt still says "your usual day is tomorrow", even on the usual day or after it. Fix: if it is already the usual day or later in the Crew's zone, skip the send and still set next week's timer.
10. [low] apps/api/src/modules/plans/repeat.ts:139 No index covers `plans.repeat_of_plan_id`, so every repeat and draft scans `plans` for live repeats while it holds the source row lock. Fix: a partial index `on plans (repeat_of_plan_id) where repeat_of_plan_id is not null` in a migration (outside this part's list).
11. [low] packages/contracts/src/routes.ts:161 The edit dropped a space: `path: "/plans/:planId",access:`. Fix: put the space back.
12. [low] packages/contracts/src/plans.ts:62 (rev1 11) The builder named the preset ids `dinner`, `drinks` and `picked`. Fix: Nilay confirms them before the apps build on them.
13. [low] apps/api/src/modules/crews/routes.ts:131 (rev1 12, also line 122) Deleting a Crew leaves its weekly timer open. It is harmless, because the handler ignores a deleted Crew. Fix: call `scheduleWeeklyPrompt(tx, crewId, null)` there.
14. [low] apps/api/src/modules/crews/routes.ts:4 (rev1 13) `crews/routes.ts` and `plans/repeat.ts` import each other. Fix: move `canInvite` to a small shared module.

What is good: the goal is met and nothing extra was built. The SQL uses only columns that exist. A stranger gets 404 before any status is shown. The draft is built as the service but returns only what the member saw in the old Plan: place ids, people they may invite today, and no votes or pitchers. The K23 time rule holds across a clock change and passes its tests. There is no personal data in the fixtures, no secret, no hard-coded path and no workflow change. Nothing on `main` was touched.

## Tests

The setup and runs below were done in this session at the branch tip, e35c3567.
- Setup:
  - `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
  - Built `huddle-engine` and `geo` with `tsc -p tsconfig.build.json`.
  - Started `dockerd` and `scripts/db-start.sh` (the services the tests do not need were left out).
  - Stopped the stack's auth, realtime and storage containers so the database could be copied, then ran `TEST_DB_FROM_TEMPLATE=1 bash apps/api/scripts/test-db.sh`: "Built tonightly_api_test as a copy of postgres".
  - The session's environment sets `TEST_DATABASE_URL` to a port with no server, so each run set it to the local stack (127.0.0.1:54422).
- `apps/api` `test/contract/plans-repeat.test.ts` (`TEST_DB_REUSE=1`, `timeout 900`): Test Files 1 passed (1), Tests 16 passed (16). Run twice in full, plus the same-time test alone once: all passed.
- `apps/api` `test/plans-repeat-time.test.ts test/route-table.test.ts test/coverage.test.ts`: Test Files 3 passed (3), Tests 23 passed (23).
- `packages/contracts` `test/plans-repeat.test.ts`: Test Files 1 passed (1), Tests 6 passed (6).
- `pnpm --filter @tonightly/api --filter @tonightly/contracts typecheck`: both `tsc --noEmit` clean.
- `eslint` on the 7 changed source files and 3 test files: clean.
- Not run (not asked for): the full suite, `turbo` and GitHub Actions.

Tests: pass
Verdict: minors only
