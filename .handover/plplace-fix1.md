Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: `DbCatalog` now uses `rankingDb(deps)`, so ranking search gets the request as an object, not a JSON string.
Added a test (failed first, passes now) and moved one Tilly pick test to an area without leftover test places.
Files changed: apps/api/src/modules/ask/catalog.ts, apps/api/src/modules/ask/test/catalog-search.test.ts (new), apps/api/test/contract/plans-lifecycle.test.ts, .handover/plplace-fix1.md
Wiring files touched: none

Tests run and result (from apps/api, through the heavy gate, own database `tonightly_plplace1`):
- New test before the change (`vitest run --config src/modules/ask/vitest.config.ts catalog-search`): FAIL, `Tests  3 failed | 1 passed (4)`
- Same after the change: pass, `Tests  4 passed (4)`
- All ask tests: pass, `Test Files  4 passed (4)`, `Tests  52 passed (52)`
- `vitest run test/scenarios`: pass, `Test Files  7 passed (7)`, `Tests  27 passed | 15 expected fail (42)`
- `vitest run test/contract/plans-lifecycle.test.ts`: with the change and the old test `1 failed | 21 passed (22)`; with the old code `22 passed (22)`; with the change and the updated test `22 passed (22)`
- `turbo run typecheck lint --filter=@tonightly/api`: pass, `Tasks:    4 successful, 4 total`

Older test changed:
- plans-lifecycle "Let Tilly pick shows one place...": area Kilimani -> Karen. Why: earlier tests in that file seed 40 plain
  places that fall in Kilimani. The search now covers the whole chosen area, so one of those can rightly be picked.
  Before, the search ignored the area. All assertions are unchanged; nothing is hidden or deleted.

Self-check against the brief:
- Area: catalog-search "returns only the places of the asked-for area" (failed before, passes after).
- `kinds: ["place"]` has no events: "returns no events when only places are asked for" (failed before, passes after; it also shows the event can be found).
- `openAt`: "leaves out a place that is closed at openAt and keeps the open ones" (failed before, passes after).
- Fail-then-pass, suite counts and the changed test: above.
- Import cycle: the modules load in all runs above; the imports behind places/discovery that I checked do not lead back to ask.

Known limits:
- "keeps to the limit" passed before the change too, so it does not prove the fix for `limit`.
- City, categories and tag filters have no test of their own; they travel in the same request object.
- Dependencies were not installed in this folder. I ran `pnpm install --frozen-lockfile --prefer-offline` (it ended with
  "ignored build scripts" for esbuild and sharp; no tracked file changed) and built the API's workspace packages.

What is left or risky:
- apps/api/src/modules/ask/suggest.ts (not in my list; found by reading, not tested): the `display` map is built only from
  `res.results`, not from the `wider` search. Picks that come from the wider search (fewer than 5 places in the area) get no
  area, price or category. Now that the area filter works, that branch can really run. Exact change: collect the rows of both
  searches (`let rows = res.results;` then add `wider.results` not already in it) and build `ids` and `display` from `rows`,
  keeping the area result when an id is in both.
- Behaviour change to expect: searches now honour the plan context (`planId`, so members' hard limits), city, area, kinds,
  opening time and limit. Places with unknown opening hours are left out when `openAt` is set, so some areas may return
  fewer picks than before.

## Founder said
nothing
