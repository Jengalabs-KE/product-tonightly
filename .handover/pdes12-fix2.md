Status: finished
Model and effort I ran as: sonnet, medium
What I did: Put back `className="fields"` on the bench table so the four `.fields` rules apply again; added a guard test in `apps/admin/test/unit/css-classes.test.ts` (failed on `admin-fields`, passes now).
Added a `/queue/[id]` bench shot (`11-queue-bench`) to the shot spec; it opens items until one has a "●" field, and checks the mark exists.
Lowered JPEG quality to 70 and made each shot fail if its file is over 150 KB (size is checked at run time on the server).
Files changed: apps/admin/src/components/QueueBench.tsx, apps/admin/test/unit/css-classes.test.ts (new), apps/admin/e2e/shots/shots.spec.ts, .handover/pdes12-fix2.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/admin test`: pass. "Test Files 4 passed (4), Tests 44 passed (44)"
- `pnpm --filter @tonightly/admin typecheck`: pass (tsc --noEmit, no output)
- `pnpm --filter @tonightly/admin lint`: pass (eslint ., no output)
- Guard test before the fix: "Tests 2 failed | 1 passed (3)"; after: "Tests 3 passed (3)"
Database tests owed: with a local Supabase stack, `pnpm --filter @tonightly/admin seed`, preview on 5186:
- `pnpm --filter @tonightly/admin e2e`
- `pnpm --filter @tonightly/admin shots`, then commit the JPEGs under `docs/design/fix-2026-12-04/pdes12/` and look at each: Today with three cards and "All clear", queue filter on one line at 1440 and a clean wrap at 1280, no violet in dark, selected nav, 48/56 rows, capsule buttons, the bench with its "●" marks.
Self-check against the brief:
- Bench class and four `.fields` rules match again, guard test fails before and passes after: done.
- Shot spec holds a `/queue/[id]` bench shot: done (typecheck passes; `shots` owed).
- Unit tests, typecheck, lint pass: done.
- Only listed files changed: yes.
- Hand-over lists the owed runs, says finished, pushed: yes.
Known limits: The guard test covers the bench table's classes, not every class in the console markup (that would need a long exception list). The shot spec was not run (no Docker here), so the bench shot's item-picking and the 150 KB check are untested in a browser.
What is left or risky: Finding 2 (shots and e2e never ran; `docs/design/fix-2026-12-04/pdes12/` missing) stays open until the server run. If a full-page shot is over 150 KB at quality 70, the spec fails and the quality needs lowering.

## Founder said
nothing
