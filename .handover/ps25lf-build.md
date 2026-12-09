Status: finished
Model and effort I ran as: claude-sonnet-5-5, high
What I did: Fixed the ps25 migration: it now loads the trigram and vector libraries first, and its `ranking.search` is main's ps13 version plus ps25's event window.
Added an SQL check for the going-out rule, and fixed test data in ps25's area test. All checks below ran on a throwaway merge with origin/main at 81b66480.

Cause: the ps25 migration copied `ranking.search` with its `set hnsw.*` clauses but not the statement that loads the vector
library first, so the non-superuser migration role got `ERROR:  permission denied to set parameter "hnsw.ef_search"`
(reproduced; last line of apps/api/.test-db.log). Second fault, found by reading and fixed: it copied the b25 search, so it
would have undone ps13's going-out rule. Checked by a function diff: the new search differs from main's only in the event window.
Of main's migrations newer than the fork, only 20261208170000_ps13_going_out.sql redefines one of
`ranking.event_pool`, `ranking.feed`, `ranking.search`, `ranking.trending_feed` (only `ranking.search`).

Files changed:
- supabase/migrations/20261209092500_ps25_freshness.sql
- packages/ranking/sql-tests/ps25_001_freshness_test.sql (7 new checks)
- apps/api/test/contract/ps25-freshness-area.test.ts (test data only, commit 16636642)
- .handover/ps25lf-build.md

Wiring files touched: supabase/migrations/20261209092500_ps25_freshness.sql

Tests run and result:
- `TEST_DB_NAME=tonightly_b25_ps25lf bash apps/api/scripts/test-db.sh`: pass. "Built tonightly_b25_ps25lf from 73 migrations."
- proconfig of ranking.search: {"search_path=\"\"",pg_trgm.word_similarity_threshold=0.45,hnsw.ef_search=100,hnsw.iterative_scan=relaxed_order}
- `RANKING_DB_NAME=tonightly_b25_ps25lf bash packages/ranking/scripts/run-sql-tests.sh` (pgTAP added to my database only):
  "total 255 checks, 2 failed, 1 files with problems". "pass ps25_001_freshness_test.sql: 39 checks";
  pltrend_001 59, pltrend_002 8, pltrend_003 19 all pass.
  The 2 failures are b25_001_rights_test.sql checks 5 and 14. They fail the same way on main's 72 migrations alone
  (ps25 migration removed). Not from this work, not fixed.
- freshness vitest config (gated): pass. "Test Files  2 passed (2)  Tests  20 passed (20)"
- going-out + ps25-freshness-area contract tests (gated): pass. "Test Files  2 passed (2)  Tests  14 passed (14)"
  First real run was 13 passed, 1 failed: the area test inserted an event with no place and no venue, which the
  constraint `events_has_venue` (20261130100300_b08_04_events.sql) forbids. I added a venue name to that one event.
  It still has no place and no assertion changed. The brief says not to fix failures that happen without my change; I
  took that to mean failures outside this work, since this is ps25's own unlanded test, in my file list and on the
  test list. Drop commit 16636642 if you read it the other way (that test is then red).
- Set-up in the throwaway copy: `pnpm install --frozen-lockfile` (exit 1 on ignored build scripts only), and a gated
  `turbo run build --filter="@tonightly/api^..."` ("Tasks:    2 successful, 2 total"), needed before the contract tests.

Self-check against the brief:
- All migrations apply from zero on the merge with main: yes, test-db.sh output above (73 migrations).
- search keeps hnsw.ef_search = 100 and hnsw.iterative_scan = relaxed_order: yes, proconfig above.
- Started events drop with no `from`, an explicit `from` keeps events on during the range: ps25_001 (39 checks) and
  search-guard (in the 20 freshness tests) pass.
- Everyday places only when `other` is asked: going-out.test.ts passes (places route) and section 6 of ps25_001 passes
  (ranking.search itself: browse, by name, with another category, with `other`).
- Hand-over names the cause and is committed: this file.

Known limits:
- I did not run the new SQL checks against the old, unfixed search, so I have not seen them fail.
- On oracle/ps25lf without main, the migration refers to `private.is_going_out`, which that branch does not have:
  search would fail when called. It must land only merged with main (or on top of it).
- No web, mobile or full-suite run (not asked).

What is left or risky:
- LANDING CONFLICT: merging origin/main into this branch conflicts in `apps/web/app/(consumer)/page.tsx` (not in my
  file list, not changed). Resolve in the `HomePage` hunk by keeping main's
  `const [tiles, tonight, week, places] = await Promise.all([` and `homeTiles(api),`, with ps25's events query
  `{ ...browseRange("tonight", now), limit: 8 }`. Do not take main's `windowRange("tonight", now, { includeStarted: true })`:
  ps25 removed `includeStarted`, and it would put started events back. In my throwaway copy I took main's side only to
  finish the merge, so the web app was not checked.
- oracle/pt26rs has a later migration (20261209120000_pt26_vibe_tags.sql) that sets `hnsw.ef_search` with no library
  load statement. It will probably fail with the same error when it lands (read, not run).
- Database left on the shared server: `ps25lf_test` (made by the contract tests; safe to drop).
  `tonightly_b25_ps25lf` is dropped. The throwaway folder ../ps25lf-merge and branch ps25lf-scratch are removed.

## Founder said
nothing
