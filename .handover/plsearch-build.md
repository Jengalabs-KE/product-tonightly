Status: finished
Model and effort I ran as: opus, medium

What I did: Built search (V26 "Find it fast") on the real search route (`GET /search`, contracts `search`, already on main) for app and web: the search bar, Right Now, category chips, tag chips, a filters sheet or form, and one set of results shown as a list or on the map.
Web: new `/search` and `/map` routes. The whole search lives in the page address, so every search is a link. Each route has loading, error, blank, empty and failed-route states. Map tiles come from OpenFreeMap (built from OpenStreetMap, no key, $0), reusing the existing map component.
Mobile: new `features/search` (`SearchScreen`, `SearchView`, `ResultsMap`, `FiltersSheet`, `model.ts`). It reuses the hub's cards, so every card shows its source and when it was checked. It also reuses the hub's area map. It has loading, error with retry, blank, empty and "Show more" states.

Files changed:
- apps/mobile/src/features/search/model.ts
- apps/mobile/src/features/search/SearchScreen.tsx
- apps/mobile/src/features/search/index.ts
- apps/mobile/src/features/search/__tests__/fakeSearch.ts
- apps/mobile/src/features/search/__tests__/model.test.ts
- apps/mobile/src/features/search/__tests__/screen.test.tsx
- apps/web/app/(consumer)/search/model.ts, load.ts, SearchView.tsx, page.tsx, loading.tsx, error.tsx
- apps/web/app/(consumer)/search/search.test.tsx, vitest.config.ts
- apps/web/app/(consumer)/map/page.tsx, loading.tsx, error.tsx
- .handover/plsearch-build.md

Tests run and result:
- `pnpm install --frozen-lockfile`: all 1,192 packages installed. pnpm then exits 1 with ERR_PNPM_IGNORED_BUILDS, because this container's pnpm does not allow build scripts. This is the base setup, not my change. Workspace packages were then built one by one with `pnpm build` (`turbo run build` failed in this container for the same reason).
- `pnpm --filter @tonightly/mobile typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors)
- `pnpm --filter @tonightly/mobile lint`: pass (no problems)
- `pnpm --filter @tonightly/mobile test`: pass
  ```
   Test Files  24 passed (24)
        Tests  408 passed (408)
  ```
  This includes the new `src/features/search/__tests__/model.test.ts` (8 tests) and `screen.test.tsx` (9 tests).
- `pnpm --filter @tonightly/web typecheck`: pass. `pnpm --filter @tonightly/web lint`: pass.
- `pnpm --filter @tonightly/web test`: pass
  ```
   Test Files  13 passed (13)
        Tests  139 passed (139)
  ```
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/search/vitest.config.ts"`: pass (the new web search and map tests)
  ```
   Test Files  1 passed (1)
        Tests  19 passed (19)
  ```
- Live check: `next dev` on port 5182, with no API running. `/search`, `/search?q=rooftop&cat=food&tags=rooftop`, `/map` and `/search?now=1&view=map` all answered 200. The blank page showed the invitation; the others showed the "can't reach search" notice. At 390 px wide the page does not scroll sideways. I stopped only the server I started.
- No CI was run (rule 11).

Self-check against the brief:
- **Chips and filters narrow results (test).** Each chip and filter adds a condition to the `GET /search` query and never removes one. Every query is checked against the route's own `SearchQuery` contract. The fake route applies the same filters as the ranking SQL. Tests that prove it:
  - Mobile: `model.test.ts` "chips and filters narrow results (fake route with the same filters)" (6 → 3 → 1 → 0). `screen.test.tsx` "chips narrow results: category, then a tag, then Right Now" (6 → 3 → 1 on screen, with the query checked each time) and "filters in the sheet narrow results only after Show results".
  - Web: `search.test.tsx` "chips and filters narrow results" (6 → 3 → 1; open now → 2; kind + bookable + rating → 2) and "Right Now narrows to open places nearby…".
- **The map shows the same results as the list (test).** Both views render from one results array. `splitForMap` puts each result either on the map as a pin or in a "Not on the map" list under it. Tests check that pins plus not-on-map results equal the list's results, exactly:
  - Mobile: `screen.test.tsx` "the map shows the same results as the list"; `model.test.ts` "the map split keeps every result".
  - Web: `search.test.tsx` "the map shows the same results as the list" (also checks the pins handed to the map component) and "the map follows chips too".
- **Your tests cover each line above.** Names are above. The states have their own tests: blank, loading, empty, error with retry, Show more (mobile only), opening a result, the `/map` default, the "Read as" line, the proof line, and hidden fields keeping the rest of the search. Every new test passes.
- **The hand-over says `Status: finished` and is pushed.** This file, on `claude/plsearch-build-a1-f0gtsy`.

Known limits:
- **The phone app has no route to the search screen yet.** No screen in the app opens `SearchScreen` yet. A one-line route file (for example `apps/mobile/app/search.tsx` with `export { SearchScreen as default } from "@/src/features/search";`) and a link from Explore or Tonight are outside this part's files. The Explore tab still uses its own older B13 search.
- **Web search tests need their own command for now.** `apps/web/vitest.config.ts` does not include `app/(consumer)/**`, so plain `pnpm --filter @tonightly/web test` does not run them. Adding `"app/[(]consumer[)]/**/*.test.{ts,tsx}"` to its `include` (with `esbuild: { jsx: "automatic" }`) would fold them in. That file was outside this part.
- **Right Now is close to the spec, not exact.** It sends: open now, places only, travel 30 minutes or less. The route has no "open for 90 more minutes" or "walk-in" filter, so those parts of `docs/product/05` are not applied. Each card is still marked "No live space info yet".
- **Area chips.** On web they search 3 km around the area's centre (no area IDs on the web yet). The phone screen has no area chip and no device location yet; the caller can pass a `where` point.
- **Events are not pins.** The route sends no map point for events, so they are always listed under the map as "Not on the map".
- **Mobile filter set.** The filters sheet has kind, open now, bookable, price band and rating. Diets and allergens stay in the Explore sheet; the route supports them, but this screen does not show them yet.
- **No API behind the live check.** No database or API ran in this container. The screens were tested against a fake route that uses the real contract, not against live ranking.

What is left or risky: The mobile route file and the web vitest include line (both above) need a session that may touch those files. No risk to the existing screens: nothing outside the listed files changed.

## Founder said
nothing
