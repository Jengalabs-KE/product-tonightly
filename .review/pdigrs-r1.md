Round: 1
Findings: 1
Blockers: 0
Majors: 0
1. [minor] supabase/migrations/20261208140000_pdig_01_trends.sql:1 The migration's timestamp sorts before four migrations already on main (20261208170000_ps13_going_out, 20261209110000_ps2011_01_data_quality, 20261209112000_pdmus_music_charts, 20261212090000_pp46_01_text_hold). On a database that already has main's migrations, `supabase db push` stops with "Found local migration files to be inserted before the last migration on remote database" and applies nothing until it is run with `--include-all`; then it applies pdig_01 last. Nothing is redefined by both sides (pdig_01 and pdmus each add their own tables, functions and differently named triggers on discovery_sources and purge_runs; ps13, ps2011 and pp46 touch none of pdig's objects), so the order gives the same end state either way. Fix: when landing, rename it to a timestamp after main's newest migration (and the one reference in src/discovery/trends/schema.py), or record that the push needs `--include-all`.
Tests: pass
Verdict: minors only

## What was checked

Round 1 was earned (decision 144 (6)): the build brief's "Done when" has a test per case; `.handover/pdigrs-build.md` pastes the targeted test output ("140 passed, 2 skipped") and a self-check with known limits.

The resolution (`git diff 57259978 39f529bb`): only the three conflicted files and the build hand-over changed. A three-way merge of the README (merge base 9c124f40, pdig parent 73f1ca42, main parent 0d9fafc6) gives exactly the head file once the markers are dropped and one blank line is put between the sections, so both sections are whole and word for word. `pyproject.toml`: `dev = ["pytest>=8.0", "instaloader==4.16.1"]`, then main's comment and `browser = ["playwright>=1.65,<1.66"]`; `[project.optional-dependencies] trends` stays. `uv.lock` requires-dev has `browser` and `dev` (instaloader, pytest); the package list keeps playwright and adds instaloader and requests. No `enabled`, `verdict` or `paused` value changed. Nothing extra.

Files both sides touched that merged with no marker: the merge commit 57259978 equals `git merge-tree` of the two parents except in the three conflicted files. `cli.py`: main's `charts` command and its music purge in `purge-source`, and pdig's `trends` sub-commands and takedown hooks, are all there and do not interfere (the SQLite purge deletes trend rows by source id, which is a no-op for a music source; the music purge runs only for a configured chart source). `001_coverage_test.sql`: both sides' additions are kept (pdig's six service-only trend tables; main's `is_going_out` function); it uses `no_plan()`, so there is no count to fix.

Rules between the sides: `fetch.py` refuses social hosts before any no-parser or job check, and the headless browser sends every request through the polite fetcher, so Instagram stays refused on every other path, browser included. `sites.py` still marks Instagram never read. `test_clearance.py`'s package ban passes with instaloader in the lock.

Current main (b86e9f51): `git merge-tree origin/main 39f529bb` is clean (no conflicting file). Main's later changes in `services/discovery` (README, `fetch.py`, `sites.py`, `store.py`, `config.py`, the night batch and category batch) merge without markers; the README keeps both new sections; main's new job-scoped site opening cannot open Instagram (no site names a job, and the social-host check runs first); main's sub-path URL takedown matches the rule the trends job already uses (OptOutList).

None of the known minors listed in the brief got worse in the merge.

Build "Done when", each checked: no conflict marker (`git grep` prints nothing); pyproject has both entries and `uv lock --check` passes ("Resolved 28 packages"); the README grep shows two lines (196 and 232); the trends and charts tests pass; the build hand-over says `Status: finished` and is on the branch.

Tests run (services/discovery, branch as it is): `uv lock --check` pass; `uv sync`; `uv run pytest tests/test_clearance.py tests/test_trends.py tests/test_trends_library.py tests/test_charts.py`: 140 passed, 2 skipped (the Postgres-only cases at test_trends.py:824 and 829). Not run: `supabase/tests/pdig_trends_test.sql`, `supabase/tests/001_coverage_test.sql` and the Postgres-only cases of `test_trends.py` (no local Supabase database in this session).
