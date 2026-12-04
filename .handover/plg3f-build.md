# plg3f-build hand-over

Status: finished

Model: sonnet, effort: high. Attempt 1. Branch: `claude/plg3f-build-a1-yu9bhb`.

## What I did

Row 19 (nothing passes the limits):
- New `apps/api/src/modules/plans/limits-line.ts`. `limitsLine` takes the kinds of limit that rule out each place and returns one line that names the shared setting to loosen: "Every place is ruled out by the shared budget. Loosen the shared budget, or add new places." It names the budget, the time or the group size (at most two, the one that rules out most places first). It never names a person.
- `loadLoop` now keeps the limit kinds per ruled-out place. `evaluateLoop` adds the line to the organiser's `plan_lock_prompt` payload (`line`) only when every place on the list is ruled out. It does not go to the group's chat (the sc-19 test checks the chat never says "budget").

Row 20 (too few people), decision D3 ("Wait for organiser"):
- `limits-line.ts` also holds `tooFewGate`, a pure rule in front of the engine's `lockStep`. With fewer than 2 in (the engine's head count, so a head count the organiser typed in counts):
  - K1 (trigger `deadline`): the organiser gets a `plan_lock_prompt` with `tooFew: true` and `question: "Go anyway, move or cancel?"` (payload `prompt` stays `"cutoff"`).
  - K2 (trigger `lock_confirm`): nothing locks, nothing more is sent. The plan stays open. If the K1 question never went out (late worker), the next look asks it once, then waits.
  - The engine's `default_pick` lock is not used in that case.
- Wiring: `handlers.ts` `plan.lock_confirm` now passes trigger `lock_confirm` (it passed `deadline` before, so K1 and K2 could not be told apart). `lock.ts` `evaluatePlan` accepts the new trigger value.
- "Go anyway" is the existing `lockPlan` (`lockOnLeader`). With fewer than 2 in it now locks as `organiser_pick` (it would have been the engine's `default_pick` or `deadline` after K2). Only the organiser or co-organiser can do it (unchanged).
- "Move" is the existing `updatePlan` with a new `proposedWindow` (it settles new K1 and K2 timers). "Cancel" is the existing `cancelPlan`. Both work from the waiting plan; I tested both.

Scenario tests: the four `it.fails` of rows 19 and 20 in `tests/scenarios/sc-11-20.test.ts` are plain tests now (they call `limitsLine` and `tooFewGate` by path; the engine, G1, is unchanged). The row 19 `it.fails` in `apps/api/test/scenarios/sc-19.test.ts` is a plain test. `tests/scenarios/README.md` findings 3 and 4 say fixed.

## Files changed

- `apps/api/src/modules/plans/limits-line.ts` (new)
- `apps/api/src/modules/plans/loop.ts` (`Loop.limitKinds`, `tooFewIn`, `limitsLineOf`, `askOrganiser`, `askedTooFew`, `evaluateLoop`, `lockOnLeader` reason)
- `apps/api/src/modules/plans/lock.ts` (trigger type, one word)
- `apps/api/src/worker/handlers.ts` (`plan.lock_confirm` trigger)
- `apps/api/test/contract/plans-lifecycle.test.ts` (new describes: row 19, row 20)
- `apps/api/test/scenarios/sc-19.test.ts` (one `it.fails` to `it`)
- `tests/scenarios/sc-11-20.test.ts`, `tests/scenarios/README.md`
- `.handover/plg3f-build.md`

## Test count lines

- `tests` package, whole suite (`pnpm exec vitest run` in `tests/`): `Test Files 13 passed (13)`, `Tests 340 passed | 1 expected fail | 48 todo (389)`. The one expected fail is row 6's `it.fails` (not mine).
- `tests/scenarios/sc-11-20.test.ts` and `catalogue.test.ts`: `Tests 54 passed | 10 todo (64)`.
- `apps/api` typecheck (`tsc --noEmit`): clean. ESLint on every changed API file and on `tests/scenarios`: clean. `tests` typecheck: clean.
- **Not run, needs the database:** `apps/api/test/contract/plans-lifecycle.test.ts` (new describes "row 19: nothing passes the limits" and "row 20: too few people") and `apps/api/test/scenarios/sc-19.test.ts`. This session has no Docker and no Supabase stack, so `apps/api/scripts/test-db.sh` cannot build the test database. These tests are written and typecheck, but they are not counted as passed. Run them on `jenga-cloud` before merge.
- `pnpm turbo run ... --filter='...[origin/main]'` could not start here ("Exec format error" spawning the package build), so I ran each package's own typecheck, lint and tests directly. No GitHub Actions were run.

## Self-check ("Done when")

- `plans-lifecycle.test.ts`, every place ruled out, the line names the setting: written ("row 19: nothing passes the limits", first test: "the shared budget"). Not run (needs the database). The line itself is checked in `sc-11-20.test.ts` (runs, passes).
- Same file, K1 with only the organiser in, prompt is "Go anyway, move or cancel?"; K2 waits: written (row 20 describe: K1 prompt; K2 leaves the plan unlocked, asks nothing more, and "go anyway" then locks it as `organiser_pick`; move; cancel; 2 in still locks; typed head count). Not run (needs the database). The gate rule is checked in `sc-11-20.test.ts` (runs, passes).
- `sc-11-20.test.ts` `it.fails` of rows 19 and 20 are plain tests: done, passing.
- `sc-19.test.ts` row 19 `it.fails` is a plain test: done, not run (needs the database).
- Hand-over `Status: finished`, pushed: yes.

## Needed outside my file list (named, not changed)

- `services/notify/src/templates.ts`, `plan_lock_prompt`: when `payload.tooFew` is true, say `payload.question` ("Go anyway, move or cancel?") instead of "Time's up for ...". Until then the push says the plain "Time's up ... Confirm the pick" line, which is still true. When `payload.line` is there (every place ruled out), the push or card can show it.
- G6 screens: read `tooFew`, `question`, `inCount` and `line` from the prompt payload. The app has no new route for "go anyway": it is `lockPlan`; "move" is `updatePlan` with a new window; "cancel" is `cancelPlan`.

## Known limits

- Whether it is "too few" is judged at the look (K1, and again at K2), not frozen at K1. If a second person says they are in between K1 and K2, K2 then locks as normal.
- Only the organiser gets the too-few question (as every `plan_lock_prompt` does today). The co-organiser does not.
- Private needs (allergy, diet, faith, age, "not tonight") are never named, as plan/12 1.5 says. `docs/product/04` gives the example "budget and halal together leave nothing open at 11pm", which names halal; I followed 1.5. If only private needs rule out the places, the line says only "add new places, or ask Tilly for more".
- Row 19's second finding in `sc-19.test.ts` ("the concierge offers 2 new options") is still an `it.fails`. It is not part of this task.
- The dedicated "move" step (plg3m1, T13) is not built on this branch. The existing `updatePlan` window change is what I tested.
- Every `plan_lock_prompt` at K2 on a nothing-passes plan still repeats (existing behaviour, not changed).

## What is left

- Run the DB tests on the server and merge-check against `plg3n2` and `plg3h` (both edit `evaluateLoop`; the "must not run beside" rule).
- Template change in `services/notify` (above).

## Founder said

(Nilay typed nothing in this session.)
