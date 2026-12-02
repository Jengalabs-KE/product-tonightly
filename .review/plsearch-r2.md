# plsearch review, round 2

Reviewed: the fix diff on `oracle/plsearch` since round 1 was collected (`0300fc3..b5ff396`: fix2, which carries fix1's
travel-wording change unchanged; I checked fix1's branch against it and the files match). I read the round 1 report,
the fix2 hand-over and the build hand-over, then the real search route (`apps/api/src/modules/places/discovery.ts`,
`packages/ranking/src/client.ts`) to check where travel is measured from.

Round 1 majors:
- Major 1 (no way into phone search): fixed. `apps/mobile/app/search.tsx` exports `SearchScreen`; the Explore tab
  shows a "Search with filters" button that pushes `/search`. Tested in `route.test.tsx`. Gaps: findings 2 and 3.
- Major 2 ("N min away" measured from the city centre): fixed on web and mobile. Web cards say "N min from the city
  centre" or "N min from Westlands". The Right Now note says where it is measured from. The real route measures from
  the area chip's centre when one is picked (web sends its `lat`/`lng`) and from the city centre otherwise. An area
  read from the words only filters and never moves the centre, so the wording is right in every web case.
  Tested for the card text only: finding 1.

Round: 2
Findings: 5
Blockers: 0
Majors: 0
1. [minor] apps/web/app/(consumer)/search/search.test.tsx:118 Major 2's fix is only partly tested on web. I removed the area from `toCard(row, now, s.area)` (load.ts:12), and separately put back the old Right Now note "within about 30 minutes" (SearchView.tsx:80). All 20 web search tests still passed both times. So a regression to "from the city centre" under an area chip, or to a note with no place, goes unseen. Fix: a page test with area "Westlands" that checks a card says "min from Westlands" and the note names the area, plus one with no area that checks "city centre".
2. [minor] apps/mobile/src/features/search/SearchScreen.tsx:105 The new full-screen `/search` route has no top safe-area inset and no back control. It is a bare ScrollView with 16 px padding, and the root Stack hides every header (src/shell/RootLayout.tsx:79). On a notched iPhone the "Search" title sits under the status bar. On iOS the only way back to Explore is the edge swipe. Other pushed screens use `Screen` (insets.top + 6) and a header with back. Fix: wrap the route in `Screen` with a back header, and test that back returns to Explore.
3. [minor] apps/mobile/src/features/search/__tests__/route.test.tsx:25 The test renders `SearchEntry` on its own, not the Explore tab. I deleted `<SearchEntry />` from `app/(tabs)/explore.tsx` and every search and Explore test still passed (6 files, 77 tests). So the way in that major 1 needed can disappear unseen. Fix: render the tab's default export (with `ExploreScreen` mocked) and find `open-search`.
4. [low] apps/mobile/src/features/search/SearchEntry.tsx:9 The button floats at bottom 24 over Explore's lists, which end only `insets.bottom + 32` below the last card. It can cover part of that card. It also shows on Explore's feed screens, and nobody has looked at it on a device (the fixer's own limit). Fix: put the way in next to Explore's search box, or pad the lists by the button's height, and look at it on a device.
5. [low] apps/web/app/(consumer)/search/SearchView.tsx:80 With an area picked, the note reads "within about 30 minutes of the Westlands". Also, the fix2 hand-over (line 16) did not run web lint, typecheck or the full web tests, though the round changed web files. I ran them: all clean. Fix: drop "the" before an area name; run each touched package's full checks in every fix round.
Tests: pass
Verdict: minors only

## Carried from round 1 (open, not counted again)
Round 1 minors and lows 3 to 12 are unchanged by this round (the fix brief said majors only). They go to
OPEN-ITEMS.md with this round's findings: web search tests outside the web test run (3), Right Now cannot be turned
off on `/map` (4), map tile failure leaves sighted users no list (5), Events plus place-only filters return nothing
with no reason (6), the filters sheet drops recently typed words (7), "Show more" offset, error carry-over and the
500 cap (8), Right Now's 90-minute rule (9), "$" price bands on web (10), event proof line with no organiser (11),
vendor name in branch and merge-commit names (12; the fix2 merge commit b5ff396 and hand-over repeat it).

## Checks I ran (cloud container, on `origin/oracle/plsearch` at b5ff396, as it is)
- `pnpm install --frozen-lockfile`: 1,192 packages. Ends with ERR_PNPM_IGNORED_BUILDS (known, harmless).
- `pnpm turbo run ...` cannot spawn tasks in this container ("Exec format error"), so I built the dependency packages
  (analytics, fixtures, huddle-engine, ui-web, geo, services/payments) and ran each check in its package:
  - web: `pnpm run lint` exit 0; `pnpm run typecheck` exit 0; `pnpm run test`: `Test Files 13 passed (13)`, `Tests 139 passed (139)`.
  - web search and map: `vitest run -c "app/(consumer)/search/vitest.config.ts"`: `Test Files 1 passed (1)`, `Tests 20 passed (20)`.
  - mobile: `pnpm run lint` exit 0; `pnpm run typecheck` exit 0; `pnpm run test`: `Test Files 25 passed (25)`, `Tests 410 passed (410)`.
- Three mutation checks (all put back afterwards): findings 1 and 3.
- No run against the real route with a database (no Docker here); I read the route chain instead.
- No CI run (rule 11).

## Done when
- Chips and filters narrow results (test): still holds. Web "chips and filters narrow results" and mobile "chips narrow
  results…", "filters in the sheet narrow…" pass.
- The map shows the same results as the list (test): still holds. Web and mobile "map shows the same results as the list" pass.
- Tests cover each line, names in the hand-over: holds for the build. For the fix, the hand-over names its tests;
  gaps are findings 1 and 3.
- Build brief rules: no spend, no personal data (made-up "Test" names), no workflow changes, no `main` changes, only
  the part's files changed. Vendor name in branch names: round 1 finding 12, carried.
