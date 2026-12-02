Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the one major in .review/p6priv-r2.md: data download no longer holds other people's Take text via `<table>_history.changed_by` sections (kept only when the old row's author_id is the caller; rest counted under `staff_decisions`). Added the README.txt line (finding 4, low, on a line I changed). Minors 2 and 3 are not fixed (brief: majors and blockers only).
Files changed: apps/api/src/modules/privacy/routes.ts, apps/api/src/modules/privacy/README.md, apps/api/test/contract/privacy.test.ts, .handover/p6priv-fix2.md

| Finding | Change | Test |
|---|---|---|
| 1 major history leak | `withoutStaffDecisions(doc, userId)` drops/filters every `*_history.changed_by` section | contract test "leaves out other people's Take text that a staff member or venue owner only changed" (needs Docker DB); plus a throwaway unit check of the function (passed, not committed) |
| 4 low readme | readme() line explaining `staff_decisions` | quoted line in routes.ts |

Tests run and result: 
- Unit check of withoutStaffDecisions (vitest, TEST_DB_REUSE=1): 1 passed.
- `tsc --noEmit` in apps/api: 0 errors in privacy files; other errors (plans module, missing @tonightly/huddle-engine, geo) exist already and are not mine.
- Contract test file apps/api/test/contract/privacy.test.ts: NOT RUN. This container has no Docker daemon, so the database tests cannot start. Run it on the server.
Self-check against the brief: Major has a fix and a test (test written, not run here, see above). Only files in the allowed list changed (git diff --stat). Hand-over pushed.
Known limits: contract test unrun; history is kept only when row_data.author_id is the caller, so other history tables (places, events) are always dropped for the caller; the `venue_reply` case uses the same takes_history path. Minors 2 and 3 (DataRights.tsx undo wording, undo deadline) left as is.
What is left or risky: run the DB contract test on the server; minors 2/3.

## Founder said
nothing
