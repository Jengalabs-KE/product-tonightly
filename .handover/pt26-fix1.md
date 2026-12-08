Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Moved the going-out rule to the server as an optional `goingOut` flag (search + GET /places), so neither app sends a category list. Rebuilt the pt26 `ranking.search` so it carries ps25's event start-time rule too. Updated the three phone snapshots.

Findings:
- 1 (major, typed "nightlife" replaced by going-out list): fixed. Web and phone send `categories` only for a picked kind, otherwise `goingOut=true`. The ranking client sends `going_out` as its own filter and keeps the word's category.
- 2 (major, web no-chip list filtered in the page): fixed. `GET /places` gets `goingOut` (`and p.category <> 'other'` before the limit); the page filter on category is gone (it still hides closed-for-good places, as before). A name search or a picked kind does not send it.
- 3 (major, migration undoes ps25): fixed. Diff of pt26's function against ps25's function (origin/oracle/ps25, `ranking.search` only), after the change: the only lines that differ are pt26's own (`vibes` declare and filters, the two vibe candidate branches, `min_r` replacing `min_q`, `place_only` / `has_filters` vibe lines, the revoke/grant lines) plus `going_out` (declaration and `not going_out or ... <> 'other'` in every place candidate branch and the final filter). The ps25 lines (`ev_explicit`, `ev_from := coalesce(..., c.at)`, the three event candidate clauses, the window check in event `rows`) are all present. 4 lines of ps25 are replaced by pt26 lines (min_q, the `place_only` last line, the `has_filters` last line, `min_q` filter) and no ps25 line is lost.
- 9 (red phone snapshots): fixed. `-u` run; diff is only the Explore chip row (Open now, Within 2 km, Under KSh 2,500, Rated 4+, vibes) and "Chill" before "Delicious" in "Write a Take" and "Take after a plan".
- 10: lint and typecheck output pasted below; the build hand-over's two wrong claims corrected: (a) the web list was NOT "exactly the same query" in results: it asked for 48 nearest and dropped everyday places in the page (finding 2); it now sends `goingOut=true` on the same other parameters. (b) Phone/web Search ("Plansy rating 4 and up", apps/web/app/(consumer)/search/model.ts, apps/mobile/src/features/search/model.ts) also send `minRating`, so the shown-rating meaning in the migration reaches them too, not only Explore's "Rated 4+". I also corrected the migration header comment that said no other caller.

Files changed:
- supabase/migrations/20261209120000_pt26_vibe_tags.sql
- packages/contracts/src/discovery.ts (adds `goingOut`; removes `GOING_OUT_CATEGORIES`, nothing uses it any more)
- packages/contracts/src/places.ts (adds `goingOut` to `PlaceSearchQuery`)
- packages/ranking/src/client.ts, packages/ranking/src/types.ts
- apps/api/src/modules/places/routes.ts, apps/api/src/modules/places/discovery.ts
- apps/web/app/(consumer)/explore/chips.ts, places-explore.tsx
- apps/mobile/src/features/explore/hub/feeds.ts
- tests: packages/contracts/test/vibes.test.ts, packages/ranking/test/chips.test.ts, packages/ranking/test/pt26-migration.test.ts (new, database-free guard), packages/ranking/test/db/chips.test.ts, apps/api/test/places-going-out.test.ts (new, database), web chips.test.tsx and places-explore.test.tsx, mobile chips.test.ts, two phone snapshot files.
Wiring files touched: supabase/migrations/20261209120000_pt26_vibe_tags.sql, packages/contracts/src/discovery.ts, packages/contracts/src/places.ts

Tests run and result (last lines):
- `pnpm --filter @tonightly/contracts exec vitest run`: pass, Test Files 4 passed (4), Tests 31 passed (31)
- `pnpm --filter @tonightly/ranking exec vitest run`: pass, Test Files 14 passed (14), Tests 264 passed (264)
- `pnpm --filter @tonightly/web exec vitest run "app/(consumer)/explore"`: pass, Test Files 7 passed (7), Tests 158 passed (158)
- mobile `vitest run src/features/explore src/ui/__tests__/screens.test.tsx src/features/me/__tests__/reskin.test.tsx`: pass, Test Files 9 passed (9), Tests 175 passed (175)
- typecheck (contracts, ranking, api, web, mobile): each printed only its `$ tsc --noEmit` line and exited 0 (mobile: `tsc --noEmit && tsc -p tsconfig.node.json`). The first api/web run found two type errors (goingOut typed boolean instead of the query-string value); fixed, then clean.
- lint (contracts, ranking, api, web, mobile): each printed only `$ eslint .` and exited 0.
- `pnpm install --frozen-lockfile` exited 1 on the known ignored build scripts (esbuild, sharp); workspace build ran fine.
- Part-Token check on commits since the base: printed nothing.

Database tests for the batched gate (written, not run):
- packages/ranking/test/db/chips.test.ts: `pnpm --filter @tonightly/ranking test:db` (new: typed "nightlife" with goingOut returns only nightlife; goingOut still fills a limit-3 list when 12 nearer places are everyday; the no-goingOut case still returns everything)
- apps/api/test/places-going-out.test.ts: the api package's database test run (`GET /places` with goingOut keeps the list full when the nearest are everyday; a name search without it still finds an everyday place)
- ps25's own SQL test (its freshness test on `ranking.search`) must be run on the combined function after both branches merge.

Self-check against the brief:
- Typed "nightlife" with no chip still narrows; neither app sends the going-out list: web chips.test.tsx, mobile chips.test.ts, ranking chips.test.ts (`going_out` sent, word category `["nightlife"]` kept); ranking database case listed.
- Web no-chip list asks the server and filters nothing by category in the page; a name search sends no goingOut: places-explore.test.tsx; GET /places database case listed.
- No chip mix returns an everyday place; a caller that sends no goingOut gets the same query as before: ranking chips.test.ts (no `going_out` key when off/missing; goingOut alone does not trigger the fallback), migration guard test (not in `place_only` / `has_filters`), database tests listed.
- pt26 `ranking.search` carries ps25's start-time rule and pt26's vibe and rating changes: packages/ranking/test/pt26-migration.test.ts.
- Three phone snapshot tests pass, diff only the chip row and tag order: mobile command above.
- This hand-over lists the database tests and is pushed.

Known limits:
- The meaning-search (vector) candidate branch takes its 60 nearest by meaning before the going-out filter (the function is not changed), so everyday places can still use up some of those 60 slots; the final filter keeps them out of the results. Other limited branches filter first.
- Web search by name with a chip on still sends `goingOut`, so it cannot find an everyday place (finding 7, not in this part).
- Web list: "closed permanently" places are still dropped in the page (as before), so the count can be below 48 for that reason only.

What is left or risky:
- Merge risk: ps25's fix part edits other lines of the same phone UI snapshot file (apps/mobile/src/ui/__tests__/__snapshots__/screens.test.tsx.snap); whichever merges second may need the snapshot re-run with `-u` and a check that only those two sets of rows differ.
- ps25's database SQL test only runs on the combined function after both merge. The ps25 migration and this one both replace `ranking.search`; this one must stay later in sort order (it is).
- Findings 4 to 8 are not in this part (open-items list). Finding 4: when F2 builds `ranking.is_going_out`, drop the `going_out` filter's callers' flag and the extra `ranking.feed` rule.
- `src/features/plan/__tests__/sheet.test.tsx` has one failure seen on the base commit: not touched.

## Founder said
nothing
