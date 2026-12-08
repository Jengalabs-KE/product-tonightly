Status: finished
Model and effort I ran as: opus, medium

What I did: One engine rule for who still owes a vote and for the two reminder times (half-way, 1 hour before close), shared by both plan flows. Group-loop plans now get reminders; timers follow the real closing time and each reminder goes once.
Added "Nudge N people" (POST /plans/:planId/nudge, organiser or co-organiser, once every 2 hours per plan, under the plan row lock) and an optional `nudge` block (counts only) on the plan view.
New reminder words in Plansy's voice that name the closing time.

Files changed:
- packages/huddle-engine/src/nudges.ts (new): VOTE_NUDGE numbers, voteReminderTimes, reminderAt, autoReminderMayGo, manualNudgeWindow, votesOwed, voterStatusesV1, voteWindowV1
- packages/huddle-engine/src/v2/nudges.ts (new): v2.voterStatuses, v2.voteWindow
- packages/huddle-engine/src/index.ts, packages/huddle-engine/src/v2/index.ts (exports)
- packages/huddle-engine/test/nudges.test.ts (new)
- apps/api/src/modules/plans/nudge-timers.ts (new): arms the plan_nudge timers, reads the last re-open
- apps/api/src/modules/plans/nudges.ts (new): automatic send, hand nudge, the organiser's nudge view
- apps/api/src/modules/plans/lock.ts: older flow arms the new times; nudgePlan now serves both flows
- apps/api/src/modules/plans/loop.ts: scheduleLoopTimers arms the reminders while the vote is open
- apps/api/src/modules/plans/close.ts: the group-loop re-open writes its "reopened" message before re-arming the timers
- apps/api/src/modules/plans/read.ts: plan view gets `nudge`
- apps/api/src/modules/plans/routes.ts: nudgeVoters handler
- apps/api/test/plans-nudges-pure.test.ts (new), apps/api/test/contract/plans-nudges.test.ts (new), apps/api/test/worker/worker.test.ts (old 50%/85% nudge test rewritten for T34)
- packages/contracts/src/plans.ts (PlanNudge, NudgeVotersResponse, optional Plan.nudge), packages/contracts/src/routes.ts (nudgeVoters)
- services/notify/src/templates.ts (plan_nudge words), services/notify/src/producers.ts (comment), services/notify/test/vote-nudge.test.ts (new)
- supabase/migrations/20261210120000_pt34_01_vote_nudges.sql (new), supabase/tests/001_coverage_test.sql (adds the new API-only table to the service-only list)

Wiring files touched:
- apps/api/src/worker/handlers.ts: `plan.nudge` passes the job's timerId to nudgePlan
- packages/contracts/src/plans.ts and routes.ts: one route, optional fields only
- supabase/migrations/20261210120000_pt34_01_vote_nudges.sql: new table `plan_vote_nudges` (plan, kind, closing time, counts; no people), RLS on, no grants
- packages/huddle-engine/src/index.ts, v2/index.ts: exports

Tests run and result:
- `pnpm install --frozen-lockfile`: links everything, then exits 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts skipped). Environment, not this change.
- `pnpm turbo run lint typecheck --filter='...[origin/main]'`: cannot run here. Turbo fails before any task with "unable to spawn child process: Exec format error (os error 8)": the pnpm 12.23.0 tool turbo spawns is a placeholder whose install script was skipped (same ignored build scripts). Ran the same tasks for the same 7 packages with pnpm directly instead:
  - `pnpm --no-bail --filter (contracts, huddle-engine, api, notify, tests, web, mobile) run lint`: all 7 Done.
  - same, `run typecheck`: 6 Done (huddle-engine, contracts, notify, api, web, mobile). `tests` Failed: `../apps/mobile/src/shell/optimistic.ts(4,59): error TS6142: Module './frame' was resolved to '/home/user/product-tonightly/apps/mobile/src/shell/frame.tsx', but '--jsx' is not set.` This file and the tests package are untouched by this part (red at the base 9c124f4), so it does not gate this part.
- packages/huddle-engine `npx vitest run` (whole package, includes test/nudges.test.ts): `Test Files  15 passed (15)` / `Tests  190 passed (190)`
- packages/contracts `npx vitest run`: `Test Files  3 passed (3)` / `Tests  26 passed (26)`
- services/notify `npx vitest run test/vote-nudge.test.ts test/templates.test.ts test/policy.test.ts test/config-catalogue.test.ts test/plan-cap.test.ts`: `Test Files  5 passed (5)` / `Tests  172 passed (172)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-nudges-pure.test.ts test/coverage.test.ts test/route-table.test.ts test/plans-repick-pure.test.ts`: `Test Files  4 passed (4)` / `Tests  31 passed (31)`

Database tests owed (server gate):
- `pnpm --filter @tonightly/api exec vitest run test/contract/plans-nudges.test.ts` (new: arming on the group loop, owed-only sending, timer run twice, moved deadline, closed plan, organiser view vs friend, who may nudge, 2-hour window, two taps at once, no names in answers, older flow)
- `pnpm --filter @tonightly/api exec vitest run test/worker/worker.test.ts` (rewritten T34 nudge test)
- `pnpm --filter @tonightly/api exec vitest run test/contract/plans-timers.test.ts test/contract/plans-cancel.test.ts test/scenarios` (existing timer, cancel and re-open paths now also arm reminders)
- `supabase/tests/001_coverage_test.sql` (new table is service-only) via the repo's database test command (`test:db`), with the new migration applied

Choices made:
- The R1 architect note (plan/19 R1) is not on this branch or on oracle/pt34 (searched `git log`, plan/, docs/, .review/). I built to this brief's numbers; nothing was changed because of the note.
- Two reminder times less than 30 minutes apart keep the later one. A vote under 1 hour gets only the half-way reminder.
- No automatic reminder within 30 minutes of the last reminder of any kind (hand nudge included), so a nudge and a timer never arrive together. That reminder is skipped, not delayed.
- "Owes a vote": group loop, any pick or In/Maybe/Pass on a listed place, or a "works" on a time slot; shape D has no vote. Older flow, voted on the places that count for quorum (3, or all if fewer), and nobody owes a vote before there are places. The older flow's "answer the time" and "pitch" nudges are gone; its reminders are now about the vote only.
- Automatic reminders go to everyone who owes, the organiser too. The hand nudge leaves out the person who taps.
- Group-loop timers are checked by their own due time against the current closing time (the loop's bookings bump the version). The older flow keeps its version check and takes the nearest reminder time.
- The tap's refusal inside 2 hours is 429 `rate_limited` with retryAfterSeconds and "You can nudge again in N minutes." Nobody left to nudge is 409 `conflict`; a closed plan is 409 `plan_closed`.
- Group-loop guests (`plan_guests`) are counted under "cannot reach", even with `reachable` on: the table holds no phone number, `reachable` is never set anywhere today, and the WhatsApp `vote_reminders` route only finds plan members. Web-guest members (users of kind guest) do get the reminder, through plan_nudge's existing `guest` WhatsApp route.

Self-check against the brief:
- Reminder times are half-way and 1 hour before closing, for both flows, with short-vote edge cases: engine test "T34 reminder times" (past times, under 30 minutes apart, under 1 hour, closed window) and "on the real closing time" (custom deadline, extension, re-open, K1, shape D). Passing.
- Only people who still owe a vote: engine test "who still owes a vote" covers voters, out, unapproved, named guests, members and light guests on both flows. Passing.
- Group-loop plan gets reminders, moved deadline replaces them, closed plan sends none, repeated timer sends no second message: code in loop.ts, nudges.ts and the plan_vote_nudges unique index; API contract test written, owed to the server gate.
- Only organiser or co-organiser can nudge; a second inside the window is refused, also two together: plan row lock plus the window check in manualNudge; window rule pure-tested in the engine; API contract test written, owed.
- No response or message names who has not voted: the response and view carry counts only (pure test checks the schema keys and strips extra fields); notify test checks the nudge words name nobody; API contract test owed.
- The message names the closing time and obeys the switch, quiet hours and daily limit: services/notify/test/vote-nudge.test.ts. Passing.
- Hand-over lists the database tests owed, says finished, and is pushed: this file.

Known limits:
- Group-loop guests without the app are never messaged (see Choices). The organiser can reach them through T33's wa.me share card, which is another task.
- Older flow re-open: votes/routes.ts (not this part's file) writes its "reopened" message after re-arming, so the half-way timer is counted from the plan's making and may be skipped. The 1-hour-before reminder is right.
- The counts in the reminder ("3 of 5 voted") come from notify's member-only counts, so guests are not in them.
- A reminder skipped by the 30-minute quiet rule is not sent later.

What is left or risky (for the screens, P4):
- Read `plan.nudge` from GET /plans/:planId. It is null for everyone but the organiser and co-organiser, and when the vote is closed or the plan has no vote. Show "Nudge {canNudge} people", plus "{cannotReach} can't be reached by the app" when above 0, and disable the button until `nextAllowedAt` when `allowed` is false. Show the closing time from `closesAt`.
- Call POST /plans/:planId/nudge (no body). Success returns `{ nudged, nudge }`. Handle 429 (`retryAfterSeconds`) and 409.
- Push deep links of the reminders go to `tonightly://plan/<id>/vote`.

## Founder said
nothing
