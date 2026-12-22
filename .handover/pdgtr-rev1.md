# Hand-over: pdgtr rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5, high
Branch: claude/pdgtr-rev1-a1-e2yj5o (from oracle/pdgtr at d57fd1f)

What I did: reviewed `git diff main...oracle/pdgtr` against the pdgtr goal and build brief. The report is in
`.review/pdgtr-r1.md`.

Result: Findings 10, Blockers 0, Majors 2. Tests: fail. Verdict: fix needed.
- Major 1: a circular import between `search_trends.py` and `adapters/__init__.py`. The brief's test command fails at
  collection, and `Store.purge_source` (the kill switch) raises ImportError in any process that imports the store
  before the adapters. The `discovery` command itself works, because cli.py imports the adapters first.
- Major 2: the term filter checks the ASCII-normalised term but stores the raw title, so a name in a non-Latin script
  next to a known venue is stored (reproduced offline with made-up names).
- Minors: SQLite purge does not stick when only this job used the store; dry runs ignore the 24-hour host rest;
  state is saved before commit and database errors skip the failure alert; `term_key` is not cut to 120 characters
  (Postgres check); the place list used for matching is the whole Overture load; term takedowns go into the
  git-tracked `config/optout.json`. Two low wording/consistency items.

Tests run: the targeted set (test_search_trends, test_adapters, test_cli, test_schedule,
test_store_freshness_takedown, test_writer) with uv. In the brief's order it fails at collection; with
test_adapters.py first: `80 passed, 32 skipped`, on Python 3.13 and 3.12. No live request to Google, no database.

Owed to the server gate: the Postgres pytest (`-m postgres tests/test_search_trends.py`) and `supabase test db` for
`pdgtr_search_trends_test.sql`, `001_coverage_test.sql` and `005_purge_drill_test.sql`.

## Founder said

(nothing in this session)
