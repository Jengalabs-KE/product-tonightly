Status: finished
Model and effort I ran as: Sonnet 5.5, medium
What I did: Merged origin/main (conflicts in app.ts and routes.ts: kept both sides). The G2 migration is now on main, so the guest-route DB test ran for the first time and passes.
Fixed check-2 findings 2, 3 and 4 in `apps/api/src/modules/guests/routes.ts`, each with a DB test.
Files changed: apps/api/src/modules/guests/routes.ts, apps/api/test/guests/guest-routes.test.ts, .handover/pguest-fixe.md (plus the merge from main)

| Finding | Change | Test (failed before, passes after) |
|---|---|---|
| c2-1 (major) routes never run against G2 schema | G2 migration (20261204130000_g2_01) is on main and merged here; test DB built from 48 migrations; guest-routes.test.ts run | all 7 tests in test/guests pass |
| c2-2 (major) withdrawn pitches shown and votable | `pi.status = 'active'` in the card query; `status = 'active'` in the vote check | "a withdrawn pitch is not shown and a vote on it is refused" |
| c2-3 (minor) party link opens guest routes | `p.kind = 'plan'` in loadPlan | "a party's link code does not open the guest routes" (404 link_gone) |
| c2-4 (minor) Maybe/Pass on B deleted pick on A | delete the pick only when value is In; Maybe/Pass clears only that option | "Maybe or Pass on another option keeps the pick" |

Tests run and result:
- Own test DB via apps/api/scripts/test-db.sh (48 migrations), `vitest run test/guests` through the heavy gate: `Test Files 2 passed (2)`, `Tests 7 passed (7)`.
- Same run with the old routes.ts put back: `Tests 3 failed | 4 passed (7)` (the three new tests fail).
- `pnpm typecheck` (apps/api): pass. `eslint src/modules/guests test/guests`: pass, no output.
- Test DB dropped after.
Self-check against the brief:
- Each blocker and major has a fix and a test: yes, table above (the two majors: c2-1 by the DB run, c2-2 by its test).
- No file outside the list changed: only apps/api and .handover from my commits; the merge brings in main's other files unchanged.
- Hand-over says finished: yes.
Known limits: I did not run the guest Playwright suite against the real API (needs the one-port harness; every browser check still runs on the mock). Full API suite not run, only test/guests, and typecheck/eslint. No Playwright run.
What is left or risky: the web page against the real routes is still unwalked; a targeted check or follow-up part should do it.

## Founder said
nothing
