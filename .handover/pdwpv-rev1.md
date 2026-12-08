# Hand-over: pdwpv rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/pdwpv-rev1-a1-wg6p71 (from origin/oracle/pdwpv, tip 99a2f8d5)

## Result

Report: `.review/pdwpv-r1.md`. Round 1. Findings 10: 1 blocker, 2 majors, 5 minors, 2 lows. Tests: pass. Verdict: fix needed.

- Blocker: the job records days the API has not loaded yet as checked, so they read as zero for good. On the suggested 03:30 Nairobi (00:30 UTC) schedule that is most or all days. Fix: re-ask a trailing overlap each run, and move `checked_through` only to the newest day returned.
- Major: a full geosearch tile (500 results) still counts as "searched in full", so `link` drops good links and deletes their views. This path is not live while robots.txt forbids geosearch.
- Major: a URL opt-out added after a link exists (the admin console path) does not stop `run`, although WIKIVIEWS.md says URL opt-outs are honoured.
- The robots.txt verdicts in the build hand-over are right. I checked both files today, logged out: geosearch is forbidden, pageviews are allowed. Network errors and 429 on robots.txt are mishandled (minor).

## Round 1 earned

Yes: the builder pasted test and lint output, a self-check per edge case, known limits and the database tests owed. The build brief file itself is not in the repo; I used the review brief's context pack.

## Tests run

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- in `services/ingest`, `timeout 900 python3 -m pytest -q tests/test_wikiviews.py tests/test_wikiviews_db.py`: `64 passed, 7 skipped in 0.23s`. The 7 skipped are all of `tests/test_wikiviews_db.py` (no `DATABASE_URL`).
- in `services/ingest`, `ruff check tonightly_ingest tests`: `All checks passed!`
- Not run: pgTAP (needs a database). No database, Docker or API call was used. Outside traffic: four logged-out reads of robots.txt (wikimedia.org, www.wikimedia.org, en.wikipedia.org). One got a 429, which is itself evidence for finding 6.

## Files

- `.review/pdwpv-r1.md` (new)
- `.handover/pdwpv-rev1.md` (new)

## Founder said

Nothing.
