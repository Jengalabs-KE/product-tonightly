# Review: ps25lf, round 1 (in progress)

Round: 1
Findings: 0
Blockers: 0
Majors: 0
Tests: running
Verdict: in progress

## Database checks run (throwaway local Postgres 16.16, pgvector 0.8.7, PostGIS 3.4, pgTAP; migrations applied as `postgres`, not a superuser)
- Scratch merge of origin/main (81b66480) into origin/oracle/ps25lf, local only: "Built tonightly_b25_ps25lf from 73 migrations."
- proconfig of ranking.search: {"search_path=\"\"",pg_trgm.word_similarity_threshold=0.45,hnsw.ef_search=100,hnsw.iterative_scan=relaxed_order}
- Control: main's 72 migrations, then the unfixed ps25 file (f8a6489c) as `postgres`:
  `ERROR:  permission denied to set parameter "pg_trgm.word_similarity_threshold"`. The fix loads both libraries, so it covers this too.
- ranking SQL tests on the merge: total 255 checks, 2 failed (b25_001 checks 5 and 14); ps25_001 39 pass.
  b25_001 5 and 14 fail the same way on main alone; the function lists they compare are identical on main and the merge.
- Section 6 against the unfixed (b25-based) search: 37 ok, 2 not ok (35 and 36). The section does catch the regression.
- ACL, security definer, volatility and proconfig of ranking.search, feed, trending_feed, event_pool: identical on main and the merge.
