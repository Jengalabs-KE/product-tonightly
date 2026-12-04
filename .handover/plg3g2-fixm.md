Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium
What I did: resolved the one conflict in `planHandlers`, keeping both spreads. Built database `tonightly_plg3g2_api` from this tree (56 migrations). Ran the required tests and typechecks; all pass.
Files changed: apps/api/src/modules/plans/routes.ts, .handover/plg3g2-fixm.md
Wiring files touched: apps/api/src/modules/plans/routes.ts
Tests run and result:
| command | pass/fail | counts | first failures |
|---|---|---|---|
| api vitest run test/contract/plans-guests.test.ts test/contract/plans-lifecycle.test.ts test/guests (own database) | pass | 5 files, 63 tests, none skipped | none |
| api vitest run test/route-table.test.ts test/coverage.test.ts | pass | 2 files, 13 tests | none |
| pnpm --filter @tonightly/api typecheck | pass | - | none |
| pnpm --filter @tonightly/contracts typecheck | pass | - | none |

Self-check against the brief:
- No marker left: `git grep -n -E "^(<<<<<<<|>>>>>>>)"` printed nothing after the resolution commit.
- Both route sets mounted: route-table, coverage, plans-guests and plans-lifecycle pass. The two handler sets share no route name (guest admin: listPlanGuests, addNamedGuest, setGuestTheyKnow, undoGuestClaim, approveGuest, removeGuest, resetPlanLink; Tilly: tillyPick, confirmTillyPick), and neither repeats a name in `planHandlers`.
- plans-guests, plans-lifecycle and test/guests pass on a database built from this tree: 63 passed, no skips reported.
- Both typechecks pass.
- This hand-over is committed.

Known limits: the full suite was not run, as the brief says.
What is left or risky: nothing. The test database `tonightly_plg3g2_api` is left on the shared server.

## Founder said
nothing
