# Hand-over: pdwmc review, round 1

Status: finished
Model: opus, effort: high
Branch: claude/pdwmc-rev1-a1-0ezb16 (from origin/oracle/pdwmc)

What I did: I reviewed the Commons photo job (diff 9c124f4...origin/oracle/pdwmc) against the review brief, DECISIONS #46 and rule 1. Report: `.review/pdwmc-r1.md`.

Result: 13 findings: 0 blockers, 3 majors, 6 minors, 4 lows. Verdict: fix needed.
- Major 1: a venue opt-out removes that venue's photos only at the next weekly run, and only if that run gets through. The 24-hour takedown rule is missed.
- Major 2: a person's name in a file title (for example "<place> by <photographer>") is matched and stored in the title, URL and attribution fields.
- Major 3: the people filter reads words only, and nothing reviews a photo before it goes public. Photos showing customers are likely to get through.

Round 1 earned: yes. Test output, lint, self-check and known limits are all in the build hand-over. The build brief itself is not in the repo, so I checked against the context pack.

Tests (on the branch as it is):
- `python3 -m pytest -q tests/test_commons.py tests/test_commons_db.py`: 84 passed, 7 skipped. The 7 skipped are the database tests in `tests/test_commons_db.py` (no `DATABASE_URL`).
- `ruff check tonightly_ingest tests`: All checks passed!

Not done: the database tests (no database here; owed at the server gate). No live call to Wikimedia: the thumbnail naming points in finding 6 were not checked live.

## Founder said

(nothing)
