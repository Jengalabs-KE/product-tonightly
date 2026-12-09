Status: finished
Model and effort I ran as: sonnet, high
What I did: Resolved the three conflicts from the main merge, keeping both sides: `pyproject.toml` dev group (pytest + instaloader) plus main's comment and `browser` group; `uv.lock` requires-dev with `browser` and a `dev` list of instaloader and pytest; README with the Instagram trends section followed by the Music charts section, text unchanged.
Files changed: services/discovery/README.md, services/discovery/pyproject.toml, services/discovery/uv.lock, .handover/pdigrs-build.md
Wiring files touched: services/discovery/pyproject.toml, services/discovery/uv.lock
Tests run and result:
- `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)"`: prints nothing.
- `uv lock --check` (services/discovery): pass ("Resolved 28 packages"). No `uv lock` run was needed; the hand edit matched.
- `uv sync` then `uv run pytest tests/test_clearance.py tests/test_trends.py tests/test_trends_library.py tests/test_charts.py`: pass. Last line: `140 passed, 2 skipped in 2.28s`. The 2 skips are the Postgres-only store tests in test_trends.py (lines 824 and 829: no DISCOVERY_TEST_DATABASE_URL set).
Self-check against the brief:
- No conflict marker left: the grep above prints nothing.
- Both the instaloader entry in `dev` and the `browser` group are in pyproject.toml; `uv lock --check` passes and test_clearance.py passes.
- README has both sections whole: `git grep -n -E "^## (Instagram trends job|Music charts)"` shows two lines (196 and 232).
- Trends and charts tests pass (counts above).
- This hand-over is pushed.
- No `enabled`, `verdict` or `paused` value changed. No request made to Instagram, Apple or Spotify; no login.
Known limits: The Postgres-only trends store tests were skipped (no database, as the brief allows). The full suite was not run, as the brief says.
What is left or risky: nothing

## Founder said
nothing
