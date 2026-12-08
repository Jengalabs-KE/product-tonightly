# pdmeta rev1: review of the Meta hashtag job, round 1

Status: finished
Model: opus, effort: high
Branch: claude/pdmeta-rev1-a1-rpp7if (from origin/oracle/pdmeta at 2235575)

## What I did
- Reviewed `git diff 9c124f40...origin/oracle/pdmeta` (12 files) and `.handover/pdmeta-build.md` against the build goal, plan/19 rows 2.8 and 2.12, DECISIONS #46 and the repo CLAUDE.md. I also read the b46 buzz migration, the writer's source controls and the store purge, so I could follow the database path.
- Report: `.review/pdmeta-r1.md`. 14 findings: 0 blockers, 3 majors, 7 minors, 4 lows. Verdict: fix needed.
- The three majors:
  1. On the database, `discovery purge-source` does not stop the next run. `PgBuzzSink` and `record_buzz` read `public.sources`, not `discovery_sources.opted_out`, so the purged rows come back the next day.
  2. Execute on `ranking.record_buzz` lets the discovery role write any buzz row, including ticket signals that raise "selling fast" and links on the public buzz sheet.
  3. A takedown for one venue never deletes its rows. There is no retention delete at all, so they stay for good and go to the warehouse.
- Checked Meta Platform Terms with a plain logged-out read of developers.facebook.com/terms ("Last updated February 3, 2026"). The builder's reading of 3.a.iii is too narrow: "includes" plus 1.f means the list is not closed. Aggregated data counts as Platform Data (12.l).

## Tests run
- `timeout 900 uv run pytest tests/test_ig_hashtag.py tests/test_social_ig.py tests/test_social_fix1.py tests/test_cli.py tests/test_schedule.py tests/test_store_freshness_takedown.py tests/test_adapters.py` (in services/discovery): pass. `107 passed, 18 skipped, 1320 warnings in 2.30s`.
- No network and no Meta call. The only web read was the public terms page.

## Database tests not run
- `packages/ranking/sql-tests/pdmeta_001_hashtag_buzz_test.sql`: not run (no database here, by design). I read it and found no error that would fail on the server. It misses two checks (finding 10).

## Known limits
- I did not find the text of decision 144 in the repo. I judged "round 1 earned" on the items the brief lists.
- Findings 1, 2 and 3 come from reading the code and SQL. None was run against Postgres.

## What is left or risky
- A fix round for the 3 majors, then round 2.
- Outside this part: the orchestrator's merge commit 2235575 on oracle/pdmeta names a branch with the AI vendor name (repo rule 8, decision 146). Not the builder's work, so not counted as a finding.

## Founder said

nothing
