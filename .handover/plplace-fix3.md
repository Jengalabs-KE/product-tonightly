Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium
What I did: "Let Tilly pick" and Tilly's picks now search twice (with `openAt` = window start, then without) and merge by id, open rows first.
The shared helper is `searchOpenFirst` in `ask/suggest.ts`; the area and wider searches both use it, and widening is counted on the merged list.
Added one test per caller (both failed before the fix) and no-duplicate-id assertions.
Files changed: apps/api/src/modules/ask/suggest.ts, apps/api/src/modules/plans/tilly-pick.ts, apps/api/src/modules/ask/test/tilly-unknown-hours.test.ts, .handover/plplace-fix3.md
Wiring files touched: none (`tilly-pick.ts` now imports `searchOpenFirst` from `../ask/suggest`)

Tests run and result:
All database runs used my own database `tonightly_plfix3`, with TEST_DB_REUSE=1, through the heavy gate, from `@tonightly/api`.
- Before the fix, `vitest run --config src/modules/ask/vitest.config.ts tilly-unknown-hours`: fail, as wanted: `Tests  2 failed | 5 passed (7)` (the two new tests)
- After the fix, `vitest run --config src/modules/ask/vitest.config.ts` (database built before the "before" run, not rebuilt): pass: `Test Files  5 passed (5)`, `Tests  59 passed (59)`
- `vitest run test/contract/plans-lifecycle.test.ts` (freshly rebuilt database): pass: `Test Files  1 passed (1)`, `Tests  22 passed (22)`
- `vitest run test/scenarios` (freshly rebuilt database): pass: `Test Files  7 passed (7)`, `Tests  27 passed | 15 expected fail (42)`
- `pnpm turbo run typecheck lint --filter=@tonightly/api`: pass: `Tasks:    4 successful, 4 total`

Self-check against the brief:
- "Let Tilly pick" offers the open place behind 31 closed ones: test "offers an open place ranked below 31 closed ones" (failed before, passes now).
- Tilly picks has it as an eligible candidate: test "has an open place ranked below 31 closed ones as an eligible candidate" (failed before, passes now).
- Unknown hours still offered and flagged by both callers: the two existing "unknown hours" tests pass.
- Known-closed never offered: "does not offer a place known to be closed at the window" and "...and never a closed one" pass.
- Widening counted on the merged list; only-closed area still widens: the count runs on the merged rows' scores; "still widens the search..." passes.
- Wider picks carry area, price, category, no place twice: "carry their area, price and category..." passes with the new no-duplicate-ids assertion.
- `planId`, `areaIds`, `kinds`, `limit: 30` and the `live` area check are unchanged; both "No `openAt`" comments are rewritten.
- Hand-over lists the files, says finished, and is committed.

Known limits:
- The SQL `openAt` check covers only the start of the window (start plus 60 minutes); the engine needs the whole window. So 30 or more higher-ranked places that are open at the start but close before the end can still hide one open all through. Shown with a temporary test (not committed): 31 places open 10:00-21:00 near the centre and one open 10:00-23:30 about 20 km out, window 19:30-22:00: "Let Tilly pick" answered `nothing`.
- From reading the code, not tested: a place with unknown hours ranked below the top 30 of the plain search is still not seen, because the `openAt` search drops unknown hours.
- Each search is now two database calls (four when Tilly's picks widens), and up to 60 places are scored per search pair (more after widening).

What is left or risky: the two limits above. Closing them needs a search option that checks the whole window and keeps unknown hours (a new migration for `ranking.search`, plus the option in `packages/ranking/src/client.ts`); not done, both are outside this part.

## Founder said
nothing
