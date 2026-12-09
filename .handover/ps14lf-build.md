Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Read admin/auth.ts and admin/index.ts to confirm what they do. Added one line for each to the end of `FREE_NETWORK_FILES` (after the `system/notify.ts` line), each with a true plain reason. Nothing in `PAID_TOOLS`, no change to the test or the admin module.
Files changed: services/agents/src/guardrails/cost-map.ts, .handover/ps14lf-build.md
Wiring files touched: none
Tests run and result: `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass
  Test Files  1 passed (1)
  Tests  54 passed (54)
Self-check against the brief:
- Both admin files listed in `FREE_NETWORK_FILES` with a true reason: auth.ts does one GET to `/auth/v1/user` on our own auth server (closed while settings are empty); index.ts only passes an optional `fetch` to `checkStaffToken`. The whole cost-map test, including "every line is true", passes.
- Whole cost-map test file passes: 54 of 54.
- Only the map (and this hand-over) changed: `git status` showed only cost-map.ts modified; the only other file on the branch is this hand-over.
- Hand-over says finished and is pushed.
Known limits: I added the lines before running the test, so I did not see the "before" failure output. The test passes after the change.
What is left or risky: nothing
Blocked on (only if blocked): n/a

## Founder said
nothing
