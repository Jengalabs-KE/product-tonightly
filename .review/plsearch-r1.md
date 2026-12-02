# plsearch review, round 1

Reviewed: `oracle/plsearch` against `main` at c65455dd5 (18 files: web `/search` and `/map`, mobile `features/search`, hand-over).
Goal: search with chips, filters and tags, the map view and Right Now work on the real search route in app and web.

Round 1 earned (decision 144 (6)): yes. The build brief has a "Done when" with a test per line. The builder ran
lint, typecheck and tests for both changed packages and pasted the counts. Its self-check and known limits are there,
and they are honest: findings 1, 3 and 9 are limits the builder listed itself.

Round: 1
Findings: 12
Blockers: 0
Majors: 2
1. [major] apps/mobile/src/features/search/SearchScreen.tsx:34 Nothing in the phone app opens `SearchScreen`: no route file under `apps/mobile/app/` and no link from Explore or Tonight. App users cannot reach the new search, so the goal's "in app" is not met (Explore still runs the older B13 search, not the real `GET /search`). Fix: add `apps/mobile/app/search.tsx` (export `SearchScreen`) and a way in from Explore or Tonight (widen the part's files for it), with a test that the route renders the screen.
2. [major] apps/web/app/(consumer)/search/model.ts:205 Web cards say "N min away" (also :215 for events), and the Right Now note (SearchView.tsx:80) says "within about 30 minutes". But the web never sends the person's location. Travel is measured from the Nairobi city centre (`display.from = "city"`), or from an area chip's centre, which the web sends as `lat`/`lng`, so the route labels it "device". A person in Karen who taps Right Now gets places within about 6 km of the CBD, each marked "8 min away". Fix: word travel by where it is measured from, as mobile `travelText` does ("from the city centre", "from Westlands"). Say the same in the Right Now note on web and mobile (SearchScreen.tsx:131). Add a test with `from: "city"`.
3. [minor] apps/web/vitest.config.ts:5 The 19 new web search and map tests are outside the web package's test run (its `include` has no `app/(consumer)`). `pnpm --filter @tonightly/web test` and turbo never run them, so they cannot catch a regression. Fix: add `"app/[(]consumer[)]/**/*.test.{ts,tsx}"` (with `esbuild: { jsx: "automatic" }`) and delete the part's own vitest.config.ts.
4. [minor] apps/web/app/(consumer)/map/page.tsx:23 Right Now cannot be turned off on `/map`. When nothing else is picked, unselecting the chip (or "Clear filters", "All of Nairobi", "Clear all") links to a bare `/map`, which turns Right Now back on. Fix: apply the default only when the address has no `now` key, and send `now=0` when it is switched off. Test the toggle.
5. [minor] apps/web/app/(consumer)/search/SearchView.tsx:125 If the map tiles fail, the map's notice says "The list has every result". In map view, though, the pinned results are only in a screen-reader-only list (`tn-sr`), so a sighted user sees nothing. Fix: in `ResultsMap`, show the pinned results as cards (or a "Show as list" link) under the map.
6. [minor] apps/web/app/(consumer)/search/SearchView.tsx:52 With "Events" chosen plus a tag chip, price, rating or "Can book", the real route drops all events (`place_only` in `ranking.search`). The page then always says "Try fewer chips" and gives no reason. The same happens in the mobile `FiltersSheet`. Neither fake route models this rule, so the tests pass where the real route returns nothing. Fix: say that these filters are for places only (or turn them off when Events is chosen), and add the `place_only` rule to both fakes.
7. [minor] apps/mobile/src/features/search/SearchScreen.tsx:162 The filters sheet applies its whole snapshot, including `q`. Words typed less than 350 ms before the sheet opened drop out of the search but stay in the box, and the debounce never runs again. Fix: apply only the filter fields from the sheet.
8. [minor] apps/mobile/src/features/search/SearchScreen.tsx:80 Three problems with "Show more". It uses `items.length` (after de-duplication) as the offset, so a shifted ranking repeats rows. The "That didn't load" state carries over into a new search. Past offset 500 the route's contract refuses the call, so "Show more" fails forever. Fix: count the rows received per search key, reset `more` when the key changes, and hide "Show more" at offset 500.
9. [minor] apps/web/app/(consumer)/search/model.ts:63 Right Now differs from `docs/product/05` ("open for at least the next 90 minutes; walk-in friendly or bookable within the hour"). The route applies only its 60-minute default and no walk-in check. The `search` contract has no `openForMin`, though `ranking.search` supports `open_for_min`. (The builder listed this as a known limit.) Fix: add `openForMin` to the contract and send 90 for Right Now, or record the gap in OPEN-ITEMS.md.
10. [low] apps/web/app/(consumer)/search/model.ts:53 Web price bands read "$", "$$", "$$$"; the mobile app uses "KSh". Fix: use the same words as mobile.
11. [low] apps/web/app/(consumer)/search/model.ts:217 When an event has no organiser, its proof line uses the event's label ("verified", "found") in place of a source. Fix: "Source not recorded", and show the label as its own word.
12. [low] .handover/plsearch-build.md:58 The hand-over line and merge commit 5fd644f both name the build branch `claude/plsearch-build-a1-f0gtsy` (repo CLAUDE.md rule 8, decision 146). The name comes from the orchestrator's branch template. Fix: rename on merge as CLAUDE.md says, and change the template.
Tests: pass
Verdict: fix needed

## Checks I ran (server, every heavy command through the gate)
- `pnpm install --frozen-lockfile`: all 1,192 packages installed. It ends with ERR_PNPM_IGNORED_BUILDS (expected on this server, harmless).
- `pnpm turbo run lint typecheck test --filter=@tonightly/web --filter=@tonightly/mobile --continue`: 12 of 12 tasks successful. Lint and typecheck clean for both.
  - web: `Test Files 13 passed (13)`, `Tests 139 passed (139)` (does not include the new search tests, see finding 3)
  - mobile: `Test Files 24 passed (24)`, `Tests 408 passed (408)` (includes the 17 new search tests)
- `vitest run -c "app/(consumer)/search/vitest.config.ts"` in apps/web: `Test Files 1 passed (1)`, `Tests 19 passed (19)`.
- No run against the real route. The shared local database has no `ranking` schema, and building one with the Nairobi import was out of proportion for this round. Instead I read the route chain against the screens: contract `SearchQuery`, the API handler, `packages/ranking` client and `ranking.search`/`place_display`. Every query both apps build passes the contract (tested).
- Against the real data: every category chip key is a real `places.category`, and all eight tag chip slugs exist in `public.tags`.
- No CI was run (rule 11).

## Done when
- Chips and filters narrow results (test): holds. Web "chips and filters narrow results" and "Right Now narrows…"; mobile "chips narrow results…" and "filters in the sheet narrow…". Each condition only adds to the query, and the real SQL treats each as an AND. Gap: the fakes miss the `place_only` rule (finding 6).
- The map shows the same results as the list (test): holds. Web "the map shows the same results as the list" (pins plus off-map equal the list, and the pins handed to the map match); mobile the same. Events have no point and are listed under the map.
- Tests cover each line, names in the hand-over: holds.
- Build brief rules: zero spend holds (OpenFreeMap, OSM based, no key). No personal data in fixtures (made-up "Test" names). Ports: the builder used 5182. No GitHub Actions. Only the part's files changed. Vendor name: finding 12.
