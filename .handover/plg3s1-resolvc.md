Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved all 22 conflict hunks in the six marker files, keeping plg3s1's time slots and main's changes together.
In `guests/routes.ts` `asGuest` takes `"vote" | "answer" | "in" | "slots"`; the slots check uses main's `over()` / `votesClosed()` errors (plg3s1's `closed()` no longer exists on main). Guest "out" keeps main's named-guest refusal and also clears slot taps.
Fixed one test count: guest routes are now seven (main's six plus `answerGuestSlots`).
Files changed: apps/api/src/modules/guests/routes.ts, apps/api/src/modules/plans/loop.ts, apps/api/src/modules/plans/routes.ts, packages/contracts/src/guests.ts, packages/contracts/src/plans.ts, packages/contracts/test/guests.test.ts
Wiring files touched: packages/contracts/src/guests.ts, packages/contracts/src/plans.ts (both sides' fields kept: `slots` and `chips` on the guest card; `works` on `PlanSlot` plus `PlanCard`)
Tests run and result:
- `git grep -n -E '^(<<<<<<<|=======|>>>>>>>)'`: empty.
- `pnpm install --frozen-lockfile`: pass.
- `pnpm turbo run build --filter=@tonightly/api^...`: could not run here (turbo binary: "Exec format error"). Built the same packages directly with `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine --filter @tonightly/contracts run build`: pass.
- `pnpm --filter @tonightly/contracts test`: Test Files 3 passed (3), Tests 25 passed (25).
- `pnpm --filter @tonightly/contracts typecheck`: pass.
- `TEST_DB_REUSE=1 ... vitest run test/coverage.test.ts test/route-table.test.ts`: Test Files 2 passed (2), Tests 13 passed (13).
- `pnpm --filter @tonightly/api typecheck`: pass.
- eslint on the three api files and three contracts files: no output (clean).
Database tests: not run, needs the database: apps/api/test/guests/guest-routes.test.ts, apps/api/test/guests/guest-rules.test.ts, apps/api/test/contract/plans*.test.ts (including plans-slots).
Self-check against the brief:
- No marker left: the Step 4 grep is empty.
- plg3s1 slot behaviour kept (from code): `PUT /plans/:id/availability` still calls `answerSlots` / `clearSlotAnswers` and returns `slotIds` (routes.ts), next to main's `askKeepOrCancel` on "cant". Guest `answerGuestSlots` route and `slots` on the card are intact. Guest "out" clears slot taps. The lock calls `agreeSlot` (not on a re-pick) and writes the chat line, change line, `plan_results` reasons and counts. `loopView` adds `works`. `setSlots` / `syncSlots` import is unchanged.
- Main's behaviour kept: imports of `repeat`, `tilly-pick`, `timers` kept; `then_note` and `card: planCard(...)` kept in `loopView`; `clock_timestamp()` kept in the plan_changes insert; main's `in`-vs-`answer` guard, named-guest "out" refusal, pick clearing after the lock, `chips` on the card and the contract test additions kept.
- Contracts carry both sides: yes; contracts tests, route-table, coverage and typecheck pass.
- `loopView` is main's: `git diff 801de84d -- loop.ts` in `loopView` shows one changed line (the `slots:` map, which gains `works`) plus one added line (`const works = worksBySlot(loop)`). Outside it: the new import, and plg3s1's lock additions (unchanged from plg3s1; `const changed` moved up above its first use).
Known limits: Turbo cannot run in this container, so I built the packages directly. Database tests not run.
What is left or risky: The slot refusal on a decided plan now uses main's `votesClosed()` / `over()` wording, as for votes. A DB test that asserts plg3s1's old message text may need a look at the batched DB gate.
Blocked on (only if blocked): n/a

## Founder said
nothing
