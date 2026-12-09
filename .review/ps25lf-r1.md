Round: 1
Findings: 3
Blockers: 0
Majors: 0
1. [low] .handover/ps25lf-build.md:21 The build hand-over pastes test output but no typecheck or lint output for what changed. I ran them on the scratch merge and they are clean (api typecheck; eslint on both contract test files; web typecheck, eslint and next build with the page.tsx resolution). Paste typecheck and lint output in future hand-overs.
2. [low] apps/api/test/contract/ps25-freshness-area.test.ts:106 The "an event with no place is left out" check is negative only. Nothing shows the no-place event is listed without `areaId`, so the check would also pass if such events were dropped for another reason. Commit 16636642 made it runnable (the insert used to break `events_has_venue`) and weakened no assertion. Add a positive check first: the event is in an unfiltered `listEvents` (`cityId` only).
3. [low] packages/ranking/sql-tests/ps25_001_freshness_test.sql:125 "search with a going-out category: an everyday place is not shown" passes on the unfixed b25-based search too, because b25 already filtered by category. It cannot catch the regression. Checks 35 and 36 do catch it (both fail on the unfixed search). Keep it as a regression check, or swap it for one that the ps13 rule alone makes pass, for example an office filed under `business` with subcategory `coworking`, asked for with `categories: ["business"]`.
Tests: pass
Verdict: minors only

## Was round 1 earned (decision 144 (6))
- Definition of done with a test per edge case: yes (in the build brief, pasted in this brief).
- Builder ran the touched tests and pasted output: yes. There is no typecheck or lint output (finding 1). The change is
  SQL plus test data, so I ran them myself and they are clean. Not a major.
- Self-check against the brief, with known limits: yes. I closed both of its limits (below).

## What I checked and how
Throwaway local Postgres 16.16 on a unix socket and 127.0.0.1:5186, with pgvector 0.8.7, PostGIS 3.4.2 and pgTAP 1.3.
`postgres` is not a superuser (`rolsuper = f`), as on Supabase. Migrations were applied as `postgres`, one psql session per
file, as `apps/api/scripts/test-db.sh` does. Scratch merge: origin/main 81b66480 into origin/oracle/ps25lf 6e78e201, in a
separate worktree, local only. Nothing from it was committed to this branch or pushed.

1. Migrations from zero on the merge: "Built tonightly_b25_ps25lf from 73 migrations."
2. proconfig of `ranking.search(uuid, jsonb)`:
   `{"search_path=\"\"",pg_trgm.word_similarity_threshold=0.45,hnsw.ef_search=100,hnsw.iterative_scan=relaxed_order}`.
3. Cause, reproduced: main's 72 migrations ("Built tonightly_b25_main from 72 migrations."), then the unfixed ps25 file
   (f8a6489c) as `postgres` gives `ERROR:  permission denied to set parameter "pg_trgm.word_similarity_threshold"`.
   That is the trigram setting, not the hnsw one the builder saw. It is the same fault (library not loaded in the
   session), and the fix loads both libraries, so it covers both.
4. The library-load statement (migration line 19) comes before every `create function`. The only `set` clauses on custom
   settings are on `ranking.search`. Each migration file runs in one session, so the load holds. This is the same
   pattern as b25_02 and main's ps13.
5. `ranking.search`, ps25 against main's ps13, line by line (diff of the two function bodies). The only differences are
   `ev_explicit`, the default `ev_from` (`c.at` instead of `c.at - 3 hours`), the start-time condition in the three event
   candidate lists (word, name, browse), and the window added to the final event filter, which covers meaning-search
   candidates. Every ps13 `everyday` / `private.is_going_out` condition is there (vector gate, word list, browse-nearest,
   browse-filtered, category-lean list, final place filter). ACL, security definer, volatility and proconfig of
   `ranking.search`, `feed`, `trending_feed` and `event_pool` are identical on main and on the merge.
6. Main's migrations newer than cee1baed: pt41_01, ps13, ps14, ps2011_01, pdmus, pdwkd, pp46_01. Only ps13 redefines a
   function that ps25 also redefines (`ranking.search`), and ps25 sorts after it and copies it. ps13 changes
   `place_pool`, `nearest_places`, `place_id_breaks`, `trending_live` and `prow_by_id`. ps25 redefines none of these.
   ps25's `ranking.feed` (pex31's plus ps25's area and Take-age rules) still reads places through them. Its new
   area candidate list is filtered by `place_pool`, so the going-out rule holds in feeds. `trending_feed` calls
   ps13's `trending_live`. Nothing dated after ps25 (pp46_01 included) touches these functions.
7. ranking SQL tests on the merge: "total 255 checks, 2 failed, 1 files with problems". ps25_001 passes all 39 checks.
   The 2 failures are b25_001 checks 5 and 14. They fail the same way on main alone. The function lists they compare
   (service key in `ranking`; `authenticated` in `public`/`private`) are identical on main and on the merge, so ps25
   adds nothing to them.
8. Section 6 against the unfixed search (main plus f8a6489c's ps25, with the library loaded by hand): "37 ok, 2 not ok"
   (35 "search: an everyday place is not shown", 36 "search by its name: an everyday place is not shown"). The section
   is not passing for another reason: check 34 (going-out place shown) guards the city filter, and checks 33 and 38
   (document written; shown when `other` is asked) guard the document.
9. Freshness unit tests (`npx vitest run --config src/modules/freshness/vitest.config.ts`): "Test Files  2 passed (2)
   Tests  20 passed (20)".
10. Contract tests `test/contract/going-out.test.ts test/contract/ps25-freshness-area.test.ts` on a copy of the merged
    database: "Test Files  2 passed (2)  Tests  14 passed (14)".
11. Typecheck and lint: `pnpm --filter @tonightly/api run typecheck` clean; eslint on both contract test files: exit 0.

## Landing (page.tsx conflict)
Merging main conflicts only in `apps/web/app/(consumer)/page.tsx`, in the `HomePage` hunk. Imports merge on their own
(`homeTiles` and `browseRange`; no `windowRange`). I resolved it in the scratch merge the way the build hand-over says:
main's `Promise.all` with `homeTiles(api)`, and ps25's `{ ...browseRange("tonight", now), limit: 8 }` events query,
with no `includeStarted`. The result passes web typecheck, eslint and `next build`. The web tests events.test.tsx,
windows.test.ts, lib.test.ts and collections.test.ts give "4 passed, 63 tests". Main adds no other caller of
`includeStarted`, `startedLookBackMinutes`, the old `weekRange().from` or the old `freshnessLine` signature. The advice
is right.

## Not checked
- Mobile typecheck and tests (ps25lf changes no mobile file).
- The builder's note that `oracle/pt26rs` (20261209120000_pt26_vibe_tags.sql) may hit the same permission error is
  outside this review. Worth a check when pt26 lands.
