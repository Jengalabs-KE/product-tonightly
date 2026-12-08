Round: 2
Findings: 7
Blockers: 0
Majors: 2

Draft: tests not run yet. This file is updated as the review goes on.

Reviewed: `git diff 6c76bacc 4efe8daf` (fix1 merge on oracle/pdmeta, 7 files), `.handover/pdmeta-fix1.md`, round 1 report.

Round 1 majors:
- R1-1 (discovery purge not stopping the Postgres run): fixed.
- R1-2 (`record_buzz` execute for the discovery role): fixed.
- R1-3 (single-item takedown not honoured, no retention): partly fixed. See findings 1 and 2.

1. [major] services/discovery/src/discovery/adapters/ig_hashtag.py:254 The per-item delete and the retention delete run only after `gate()` lets a call through. Off switch, console pause or no token means the old rows are never deleted. Suggested fix: run the cleanup before the call switches.
2. [major] packages/ranking/sql-tests/b25_001_rights_test.sql:22 The rights test lists every ranking function service_role may call. The four new hashtag functions are not on that list, so the test fails on the server. Suggested fix: add the four names.
3. [minor] packages/ranking/sql-tests/pdmeta_001_hashtag_buzz_test.sql:108 The test uses fixed 2026-12 dates. `prune_hashtag_buzz()` uses `now()`, so the test starts failing in mid-January 2027.
4. [minor] services/discovery/README.md:203 On Postgres, `discovery takedown --item` does not reach the hashtag rows of a place discovery did not create.
5. [minor] supabase/migrations/20261209113000_pdmeta_hashtag_buzz.sql:38 A forged `discovery_sources` link lets the wrapper and the deletes act on another source.
6. [minor] services/discovery/src/discovery/adapters/ig_hashtag.py:316 A missing or broken hashtag list deletes the rows of every item.
7. [minor] services/discovery/src/discovery/adapters/ig_hashtag.py:316 Finding an item that left the list depends on the state file.

Tests: not run yet
Verdict: fix needed
