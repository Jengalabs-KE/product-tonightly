Status: finished
Model and effort I ran as: Opus 5.5 (opus), high
What I did: Review round 1 of branch oracle/plsocial (bc498be) against origin/main, checked against the build briefs' "Done when" lines (plsocial-ig-a2, plsocial-fbtt-a1). Report only, no fixes: `.review/plsocial-r1.md`.

Result: fix needed. 11 findings: 3 blockers, 1 major, 5 minor, 2 low.
- Blocker: every dateless social lead (IG event leads, all FB post leads, all TikTok leads) is hard-rejected "no date" by scoring.py and never reaches a person, so with zero spend TikTok finds nothing. Proven by a dry run of pipeline.run.
- Blocker: the real fetcher (fetch.py) refuses the Meta API hosts, drops the usage headers, hides 4xx bodies and has no POST, so no social source can make a live call and the rate-limit rule cannot work live. No part owned fetch.py.
- Blocker: fb_page_connected and tiktok_connected are not registered or configured. Adding only the config crashes the whole run (KeyError in pipeline.py:206).
- Major: a cancelled or retimed Facebook Page event with no new post keeps replaying for up to 7 days.
The fixes for findings 1 and 2 touch scoring.py and fetch.py, which were outside both parts' file lists. The next fix part needs them on its list.

Round 1 earned (decision 144 (6)): yes. Both briefs have "Done when" with a test per line. Both hand-overs paste full test counts and say no lint is configured (README names none). Both have a self-check with known limits.

Tests run (on the branch as it is, before my report files existed):
- `uv` is not installed on the server, so I used an existing discovery virtualenv with the pinned dependencies (pytest 9.2, trafilatura) and `PYTHONPATH=src` pointing at this branch's code (checked: `discovery.__file__` is in this worktree). I ran it through the heavy-test gate: `heavy -- python -m pytest -p no:warnings -q` in services/discovery. Result: 228 passed, 80 skipped, 0 failed, exit 0. The 80 skips are the Postgres tests (no DISCOVERY_TEST_DATABASE_URL); this change does not touch the store.
- My own dry-run checks (scripts in ~/Work/scratch/2026-12-03-plsocial-rev1/): the IG, FB and TikTok fixture items through pipeline.run, printing each decision and its reasons.
- No CI and no lint: none is configured for discovery (rule 11).
- test_social_ig.py's git-diff test fails on this branch now that this report is committed (checked: stray .handover/plsocial-rev1.md and .review/plsocial-r1.md; finding 8). It passed before.

## Founder said
nothing
