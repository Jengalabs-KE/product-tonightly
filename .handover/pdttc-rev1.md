# Hand-over: pdttc review, round 1

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/pdttc-rev1-a1-zwpukz, from origin/oracle/pdttc at ee9732f8.

## What I did

- Checked every item under Needs. All present: the branch, the build hand-over, TIKTOK_TRENDS.md, the four modules, both test files, the migration, and python3 3.13 with pip. Round 1 was earned: the build hand-over has a self-check against each "Done when" line with named tests, pasted test output and known limits.
- Reviewed `git diff 9c124f40...origin/oracle/pdttc` (10 files) against the build brief, plan/19 rows 2.12 and 2.14 (c), DECISIONS #46 and repo rule 1. To read the migration I also read the schema it relies on: sources, source_optouts, takedown_requests, `admin_takedown_hold`, `admin_venue_opted_out`, buzz_optouts, purge_source, and the places and events columns.
- Ran a scratch probe (not committed; no network) on the real matcher, to confirm findings 1 and 2.
- Wrote `.review/pdttc-r1.md`: 14 findings, 0 blockers, 4 majors, `Tests: pass`, `Verdict: fix needed`. Every "Look for" point (1 to 7) has an answer in the report.
- One step out of order: I ran the tests before writing the report. The brief asked for the report first. The tests are local and fast, and the order changed no result.

## Tests run

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: ok
- in services/ingest, `timeout 900 python3 -m pytest -q tests/test_tiktok_trends.py tests/test_tiktok_trends_db.py`: `43 passed, 7 skipped in 0.24s`
- in services/ingest, `ruff check tonightly_ingest tests`: `All checks passed!`

## Database tests not run

- `tests/test_tiktok_trends_db.py` (7 tests): skipped, no DATABASE_URL.
- `supabase/tests/pdttc_tiktok_trend_counts_test.sql` (pgTAP): not run. I started no database, as the brief says.

## Main findings (majors)

1. Generic names ("Rooftop Bar", "Live Music", "Ladies Night") turn country-wide generic hashtags into one venue's or event's count.
2. One-word names, or names of 4 or more words, that are a person's name get past the person check, and the hashtag is stored.
3. Venue opt-outs by name, outside ID, domain or handle (the admin console's own rule) are not honoured. Only a place uuid pattern counts.
4. Stored rows stay when the admin console removes a listing or opens a takedown. Only the CLI takedown or a purge deletes them.

## Known limits

- I did not reach TikTok or any web page. The findings on robots.txt, the terms and the page are judged from the builder's record only.
- The database findings come from reading the code. Proof waits for the server gate.
- The stop (terms `forbidden`, public data `no`) is not a finding. It is set out for Nilay and is not resolved in code.

## What is left or risky

- Fix round for the 4 majors, then round 2. The minors and lows can go in the same fix.
- Database tests are still owed on the server.
- Nilay's call on DECISIONS #46 against the stop rule is still open. Even with a "go", there is no public route.

## Founder said

nothing
