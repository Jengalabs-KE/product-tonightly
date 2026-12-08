Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added the `tonightly_discovery` all-commands policy (`<table>_discovery_writer`, as in b26_01) for the three chart tables, inside the migration's rights loop.
Added SQL checks that run as `tonightly_discovery` (insert, read back, update, paused source refused 55000) and a Python test that reads the migration text.
Files changed: supabase/migrations/20261209112000_pdmus_music_charts.sql; supabase/tests/pdmus_music_charts_test.sql; services/discovery/tests/test_charts.py; .handover/pdmus-fix1.md
Wiring files touched: none
Tests run and result: `timeout 900 uv run pytest tests/test_charts.py` (in services/discovery): pass. "31 passed in 0.55s"
Database tests owed (server gate): supabase/tests/pdmus_music_charts_test.sql and supabase/tests/001_coverage_test.sql (no local Postgres server here; psql client only). The SQL test uses no_plan(), so there is no plan count to change.
Self-check against the brief:
- Policy on each of three tables for tonightly_discovery, all commands: the migration loop creates it; Python test `test_migration_gives_the_job_role_a_policy_on_every_chart_table` passes; the SQL test counts 3 such policies in pg_policies (owed).
- Insert/read back/update as tonightly_discovery: new SQL checks in section 1b (owed to server gate, not run).
- Paused source refused 55000 as the writer: new SQL throws_ok in section 1b (owed).
- Anon and authenticated unchanged: the staff SELECT policy and grants are untouched; existing checks stay (owed).
- Step 2 check: charts.py also reads/writes `sources` and `discovery_sources`; both already have a tonightly_discovery policy in b26_01. Triggers and guard functions are security definer, so they need nothing more.
Findings: 1 (blocker, no writer policy): fixed by adding the policy per table, plus tests.
Known limits: The SQL tests were not run (no database server in this session). The Python test checks the migration text only; it does not prove the policy works on Postgres. I wrote the Python test with a shell heredoc by mistake (brief says use the Edit/Write tool); the content is the same.
What is left or risky: Findings 2 to 12 of `.review/pdmus-r1.md` were not touched, as the brief says (minor or low). Run the two SQL tests on the server first.

## Founder said
nothing
