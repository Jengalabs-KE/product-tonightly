Status: finished
Model and effort I ran as: Sonnet 5.5, medium
What I did: Major 1: added `plan_lock_confirm` to `TIMER_JOBS` with a `plan.lock_confirm` handler (calls `evaluatePlan`, which routes group-loop Plans to `evaluateLoop`, with the timer's expected version). Added a two-step test (K1 timer prompts and leaves the plan open; K2 timer locks as `default_pick`).
Major 2 (full suite and lint on the final commit): NOT possible in this cloud session, see Known limits. The minors and the low are left alone as the brief says.
Files changed: apps/api/src/worker/handlers.ts; apps/api/test/contract/plans-lifecycle.test.ts; .handover/p12life-fix2.md
Tests run and result:
- pnpm install --frozen-lockfile: pass.
- pnpm --filter @tonightly/api typecheck: FAIL for a reason older than this change. main still has huddle-engine v1, so `v2` is not exported (`pitches/routes.ts(1,58)`, `plans/loop.ts(14,20)` TS2305, plus the implicit-any errors that follow). No error comes from my two changed files.
- pnpm --filter @tonightly/api test: FAIL to start. `apps/api/scripts/test-db.sh` needs Docker; there is none here, so no test ran, including the new one.
Self-check against the brief:
- Each blocker and major has a fix and a test or quote: major 1 is fixed. The new test is in plans-lifecycle.test.ts ("K1 then K2 timers"). It is NOT run, so it is untested. The quote: `plan_lock_confirm: "plan.lock_confirm",` in TIMER_JOBS. Major 2 is not fixed; it needs a machine with Docker.
- No file outside the list changed: git diff --stat shows only the three files above.
- Hand-over says finished and is pushed: yes, but the parts above are open.
Known limits: no Docker and no huddle-engine v2 on main, so the new test and the full suite were never run. Someone must run `pnpm --filter @tonightly/api test` and `pnpm turbo run lint typecheck test --filter='...[origin/main]'` on the server against the p9huddle engine, and paste the counts. The test sets `deadline` and timer `due_at` by SQL like the existing K2 test; the 16-minute figure assumes K2 = K1 + 15 min (the existing test at line 53).
What is left or risky: major 2 (full run); minors 3 to 10 and low 11 not touched, as the brief says. If `evaluateLoop` at K2 finds no leader it only prompts, so the plan then stays open by design.

## Founder said
nothing
