# Hand-over: ps25, review round 2

Status: finished
Model and effort: opus, high
Branch: claude/ps25-rev2-a1-d12nih (from origin/oracle/ps25 at 30e9cd1d)
Report: .review/ps25-r2.md (2 findings: 0 blockers, 0 majors, 2 minors; Tests: pass; Verdict: minors only)

## Founder said

Nothing. Nilay typed nothing in this session.

## What I reviewed

Only the fix diff `git diff 6e7258af 30e9cd1d`, against round 1's report (.review/ps25-r1.md) and the fix hand-over (.handover/ps25-fix1.md).

## Round 1 majors

1. `GET /trending` showed started events: **fixed.** The copy of `ranking.trending_feed` at the end of `20261209092500_ps25_freshness.sql` matches `20261206130000_pltrend_01_trending_now.sql:313` word for word, except for one added line (`and (l.kind <> 'event' or exists (... e.starts_at >= now()))`). Signature, `stable security definer`, `search_path = ''`, limit and order are the same. `create or replace` keeps pltrend_01's revoke and grant lines. `origin/main` has no migration after the merge base (cee1baed), and no later migration redefines `trending_feed`. Test: `packages/ranking/sql-tests/pltrend_001_trending_test.sql` lines 206-211 (started 2 hours ago: gone; place still shown; moved back to the future: shown). I read it as a first run: the event updates fire only the docs, day-parts and touch triggers, and restoring the original times leaves section 7 as before. Not run (no database).
2. Web sent a past `from`: **fixed.** `browseRange` (windows.ts:158) keeps `from` only when it is after now, and always keeps `to`. `weekRange` sends only `to`. Home, /events and the sitemap use them. Edges I checked by hand: 16:57 keeps `from` = 17:00; exactly 17:00 drops it; 00:30 and 02:00 (still the night before in the city) drop it, `to` 05:00; Sunday 23:00 drops it, `to` Monday 05:00; Monday 05:00 keeps next Friday 17:00. The API with no `from` starts at now (`eventWindow`). Nothing references `includeStarted`, `startedLookBackMinutes` or `lookback.test.ts` any more (grep). Tests: `apps/web/app/(consumer)/events/events.test.tsx` (never a `from` at or before now; started events not shown) and `apps/web/src/consumer/test/windows.test.ts` ("browse ranges never send a from at or before now"). Both pass. New minor finding 1: without a changing `from`, the cached answer can be stale for much longer than the 5 minutes the doc promises.
3. pt26 would undo the search rule: **fixed in pt26 and guarded here, with a weaker guard than it says.** pt26-fix1's `ranking.search` carries `ev_explicit`, the `ev_from` default `c.at`, the three `cand` conditions and the `rows`-step window. The guard picks the last file by name order and passes on pt26's real file (put in the working tree with `git restore --source`, never staged, then removed). A later whole copy of b25_02 makes it fail (checked). A partial regression (rows-step window removed, browse branch put back to the old rule) still passes (checked). That is minor finding 2. Test: `apps/api/src/modules/freshness/test/search-guard.test.ts`.
4. For You chose the area after its candidates: **fixed.** The new `cand` line selects `ranking.place_docs.place_id` (uuid, like the other branches) `where areas is not null and ad.city_id = c.city_id and ad.area_id = any (areas)`. There is an index on `place_docs(area_id)`. With no area it adds no rows; with an unknown or other-city area (`'{}'`) it adds nothing either. `ranking.place_pool(c, null)` has no distance limit, so it does not drop the area's places again, and it still leaves out places that are not live or not open or unverified, and places that break a limit. Test: `packages/ranking/sql-tests/ps25_001_freshness_test.sql` section 4b. I read it as a first run: the far place is about 44 km away, old (300 days), not bulk-new, not picked, not rising; `refresh_places` copies `area_id`; ids 13 and 23 are not used elsewhere in the file. Not run (no database).

## Other checks

- Round 1 findings 5 and 9: the mobile snapshot diff is only "Details checked 3 days ago" to "Checked 1 Dec 2026" (two lines). The mobile e2e pattern matches what `PlaceScreen.tsx:61-63` can show. `feeds.test.ts` changed one line in the expected set to `e.starts_at >= $1`. No assertion was loosened.
- Shell-edited migration: the diff is two clean hunks (the `cand` line and the appended function), with nothing damaged or repeated, and the file ends properly.
- Doc 23 matches the code, except the 5-minute cache claim (finding 1) and the guard claim (finding 2).
- No secrets, real people's data, workflow changes or `main` changes in the diff.
- Re-ran round 1 attacks: no web or mobile caller still sends a `from` in the past (mobile sends `from` = now, which the route treats as starts at or after now); no 3-hour look-back is left in web or API code.

## Tests run (targeted)

- `pnpm install --frozen-lockfile`: exit 1 on ignored build scripts (esbuild, sharp), as known; packages linked.
- Workspace build (`@tonightly/web^...`, `@tonightly/mobile^...`, `@tonightly/geo`): exit 0.
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/freshness/vitest.config.ts`: `Test Files  2 passed (2)` / `Tests  20 passed (20)`
- `pnpm --filter @tonightly/web exec vitest run "app/(consumer)/events" src/consumer/test`: `Test Files  9 passed (9)` / `Tests  186 passed (186)`
- `pnpm --filter @tonightly/mobile exec vitest run src/ui/__tests__/screens.test.tsx src/features/explore/__tests__/screens.test.tsx`: `Test Files  2 passed (2)` / `Tests  55 passed (55)`
- Guard test with pt26's migration in the working tree: `Tests  2 passed (2)`. With a later old b25_02 copy: 1 failed (as it should). With a partial regression: 2 passed (finding 2). All temporary files were removed; `git status` was clean.

Could not run: the database tests (ps25_001, pltrend_001, feeds.test.ts, contract and admin trending tests; no database here) and the two end-to-end specs. Database tests are not counted as run.
