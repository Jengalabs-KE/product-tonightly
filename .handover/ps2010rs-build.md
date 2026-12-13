Status: finished
Model and effort I ran as: sonnet, high
What I did: Removed the three conflict marker lines at the end of nairobi.toml.
Kept the ps2010 partner-feeds comment block first, one blank line, then main's whole music-charts block.
Changed nothing else; no source was enabled.
Files changed: services/discovery/config/cities/nairobi.toml (plus this hand-over)
Wiring files touched: none
Tests run and result:
- `uv run pytest tests/test_partner_feeds.py tests/test_charts.py tests/test_social_ig.py tests/test_night_batch.py tests/test_cheap.py tests/test_b26lite.py tests/test_extract_local.py tests/test_seedapply.py tests/test_plb26b_parsers.py` (from services/discovery): pass.
  Last line: `425 passed, 12 skipped, 840 warnings in 6.95s`.
- The 12 skips are all for lack of a database (`DISCOVERY_TEST_DATABASE_URL` not set): 1 in test_partner_feeds.py, 9 in test_b26lite.py, 1 in test_extract_local.py, 1 in test_plb26b_parsers.py.
- The warnings are a DeprecationWarning in src/discovery/pages.py:138 (`re.split` maxsplit positional); not from this change.
Self-check against the brief:
- No conflict markers: `git grep -nE "^(<<<<<<< |=======$|>>>>>>> )"` over the whole repo prints nothing. The file was the only hit before.
- Partner example present, commented out, no partner configured: it is 16 comment lines; test_partner_feeds.py passes (its one DB test was skipped).
- Main's music charts unchanged: test_charts.py passes. `git diff origin/main -- services/discovery/config/cities/nairobi.toml` shows only the 17 added partner-feed lines (16 comments and one blank line); both `[[music_charts]]` entries keep `enabled = false` and their verdicts.
- Other city-config tests: pass (command above).
- Hand-over says finished and is pushed.
Known limits: 12 database tests skipped (no Postgres here); they do not read this file's changed part.
What is left or risky: nothing

## Founder said
nothing
