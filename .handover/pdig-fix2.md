Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added `instagram_target()` (job.py) that parses any *.instagram.com URL into a tag, location id or handle; `target_blocked` and `forget_by_url` now match on that key, including long or mixed-case entries already in the opt-out list.
`cmd_takedown` writes the canonical entry (handles / bare location URL / lower-case tag URL) to the opt-out file and `discovery_optouts`, and says so when an Instagram URL matched no trends target.
Seven new tests, one per URL form.
Files changed: services/discovery/src/discovery/trends/job.py, services/discovery/src/discovery/cli.py, services/discovery/tests/test_trends.py, services/discovery/README.md, .handover/pdig-fix2.md
Wiring files touched: cli.py (cmd_takedown only)
Tests run and result: `uv run pytest tests/test_trends.py tests/test_trends_library.py tests/test_cli.py tests/test_store_freshness_takedown.py`: pass, "90 passed, 11 skipped in 3.41s". optout.py and store.py not changed, so the round-1 regression files were not run. `uvx ruff check` on job.py, cli.py, test_trends.py: 19 findings, nearly all old style findings on lines I did not touch; new ones are 5 RUF059 "unused `fake`" in my new tests (test_trends.py, new test unpacking).
Database tests owed (server gate): none new (the skipped 11 are the existing Postgres variants; my `discovery_optouts` insert uses the same `on conflict do nothing` form as the existing code).
Self-check against the brief:
- Location URL with slug not read again, rows deleted: test_takedown_location_url_with_slug.
- Mixed-case profile and tag URL: test_takedown_mixed_case_profile_url, test_takedown_mixed_case_tag_url.
- m.instagram.com profile URL: test_takedown_mobile_host_profile_url.
- Next plan from saved list alone: each test reloads `OptOutList.load(opt)` and calls `plan_targets`; test_takedown_long_mixed_case_entry_already_in_list covers stored long entries.
- Opt-out file and `discovery_optouts` hold the canonical entry: asserted in the slug, profile and tag tests.
- Post/reel URL: test_takedown_post_url_matches_no_trends_target (rows unchanged, no handle added, output line).
- Look-alike host: test_look_alike_host_matches_no_trends_target.
- Earlier takedown tests pass unweakened: pytest run above.
Known limits: Reserved first segments are a fixed list (p, reel, reels, tv, stories, explore, accounts, ...); an account whose name equals one is not matched by URL. Shortened links (instagram.com/s/..., ig.me) are not resolved. A takedown URL with a numeric location id different from the configured one does not match.
What is left or risky: Findings 2 to 4 of round 2 are untouched (reload error status, post-save re-check, takedown for non-Instagram URLs loading the trends config). Note `record_instagram_takedown` runs before the trends-config part of `cmd_takedown`, so a bad trends TOML (finding 4) still raises after the opt-out is saved.

## Founder said
nothing
