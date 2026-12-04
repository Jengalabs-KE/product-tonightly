Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: Tilly pick and Tilly picks no longer send `openAt` to the search; the engine fails closed places and flags unknown hours.
`display` now covers both searches. Tilly picks widen when fewer than 5 area places are not known to be closed.
Files changed: apps/api/src/modules/plans/tilly-pick.ts, apps/api/src/modules/ask/suggest.ts,
apps/api/src/modules/ask/test/tilly-unknown-hours.test.ts (new), .handover/plplace-fix2.md
Wiring files touched: none

Tests run and result (from apps/api, through the heavy gate, own database `tonightly_plplace2`):
- New tests before the fix: FAIL, `Tests  3 failed | 1 passed (4)` (the one pass is the closed-place guard, true before too)
- Widening test before its change: FAIL, `Tests  1 failed | 4 passed (5)`
- `npx vitest run --config src/modules/ask/vitest.config.ts`: pass, `Test Files  5 passed (5)`, `Tests  57 passed (57)`
- `npx vitest run test/contract/plans-lifecycle.test.ts` (freshly built database): pass, `Test Files  1 passed (1)`, `Tests  22 passed (22)`
- `npx vitest run test/scenarios` (freshly built database): pass, `Test Files  7 passed (7)`, `Tests  27 passed | 15 expected fail (42)`
- `pnpm turbo run typecheck lint --filter=@tonightly/api`: pass, `Tasks:    4 successful, 4 total`
- Note: run on the database the ask tests had just used, plans-lifecycle gave `3 failed | 19 passed (22)` and scenarios
  `2 failed | 25 passed | 15 expected fail (42)` (timer and notification checks). Both pass on a fresh database, so I take
  it to be left-over rows from sharing one database. I did not trace which rows.

Self-check against the brief (all new tests are in tilly-unknown-hours.test.ts):
- No-hours place offered by "Let Tilly pick", flagged: "offers a place with unknown hours in the chosen area, flagged"
  (the proposal says "Worth a look"; the confirmed pitch carries "opening hours not confirmed").
- No-hours place offered by Tilly picks, flagged: "offers a place with unknown hours in the Plan's area, flagged, and never a closed one".
- Closed place not picked: "does not offer a place known to be closed at the window" (Let Tilly pick) and the test just above (Tilly picks).
- Wider picks carry area, price and category with 2 places in the area: "carry their area, price and category when the Plan's area
  has only 2 places" (every candidate is compared with its database record).
- Area result wins on a clash: the code drops a wider row whose id the area search returned. No test: area, price and category
  come from the same place record in both searches (`ranking.place_display`), so the two cannot differ in what is used.
- Files listed, status set, committed: this file.

One change beyond the brief's two fixes (in suggest.ts): without `openAt`, closed places counted towards "fewer than 5 in the
area", so an area with 5 closed places never widened and answered "nothing fits". The count now leaves out places the engine
fails on hours. Test: "still widens the search when the Plan's area holds only closed places".

Known limits:
- Closed places now take some of the search's 30 rows before the engine drops them. In a large area, or in Let Tilly pick
  with no area, 30 closed places ranked first would give "nothing" although open ones exist further down.
- Widening counts only the hours failure; places failing another limit still count towards the 5, as before.
- When the search widens, a place with unknown hours in the Plan's area competes on score with places elsewhere and can lose.
- Tilly picks now score the places twice when it widens (one extra database transaction).
- Review findings 3 to 5 are out of scope and unchanged.

What is left or risky: nothing beyond the limits above. A search mode that keeps unknown-hours places and drops closed ones
would remove the 30-row limit; it needs a migration.

## Founder said
nothing
