Status: blocked
Model and effort I ran as: sonnet, medium
What I did: Read .review/p12life-r1.md. Made no code changes.
Files changed: .handover/p12life-fix1.md only
Tests run and result: none run
Self-check against the brief: not done, blocked before the fix.
Known limits: none beyond the block.
What is left or risky: Major 1 (K2 lock timer never fires) and major 2 (full tests and lint, pasted). Majors 3-11 are minors/low and stay out unless on a changed line.

Blocked on: Major 1's fix needs `apps/api/src/worker/handlers.ts`: add `plan_lock_confirm: "plan.lock_confirm"` to `TIMER_JOBS` and a `plan.lock_confirm` handler that calls `evaluatePlan(..., { trigger: "lock_confirm" })`. That file is not on this brief's "Files this part may touch" list, and the brief says never to change files outside it. The review also names that file. The rest of the fix is in scope (`plans/lock.ts` trigger type, a two-step K1/K2 test in `plans-lifecycle.test.ts`). Needed: the orchestrator adds `apps/api/src/worker/handlers.ts` to the allowed list, or says to do it another way. Looked in: the brief, .review/p12life-r1.md, src/worker/handlers.ts and worker.ts (the sweep fires only kinds in TIMER_JOBS).

## Founder said
nothing
