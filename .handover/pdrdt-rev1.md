# Hand-over: pdrdt, review round 1

Status: finished
Model and effort: opus, high
Branch: claude/pdrdt-rev1-a1-tk8x0s (started from origin/oracle/pdrdt at 3d1fde9e)
Report: `.review/pdrdt-r1.md`

## What I did

- Checked every item under Needs: branch `oracle/pdrdt`, the build hand-over, the five named files, python 3.13 with uv. No database, key or Reddit account was used.
- Checked that round 1 was earned (decision 144 (6)). It was: the build hand-over has a "Done when" self-check with a test per edge case, pasted test output, known limits and the terms verdict.
- Reviewed `git diff 9c124f40...origin/oracle/pdrdt` (19 files) against the build rules, the "Done when", DECISIONS #46 and the "Look for" list. I started with the shared fetcher changes and personal data.
- Checked suspected faults offline with throwaway scripts in my scratchpad (not committed): the name-matching results, a 200 answer that is not a listing, and a 429 followed by later runs with the stored host rest.
- I only reported; I fixed nothing.

## Result

11 findings: 0 blockers, 3 majors, 4 minors, 4 lows. Verdict: fix needed.
- Major 1: the failure alert is never resolved. On Postgres a second outage is silent; on SQLite every failed run from the 3rd on sends another alert.
- Major 2: generic event titles ("Comedy Night", "Jazz Night", "Sunday Brunch") count every time the phrase is used, for every item with that title.
- Major 3: the person-name rule is got round by capitals or lower case ("JOHN KAMAU") and by one-word first names ("Wanjiru"). No personal data is stored, but counts are wrong.
- The shared fetcher, `sites.py`, `config.py`, `writer.py` and `schedule.py` changes loosen nothing for other sources. No personal data or secrets reach the store, logs or errors.

## Tests run

- `timeout 900 uv run pytest -p no:warnings -o addopts="" tests/test_reddit_counts.py tests/test_store_freshness_takedown.py tests/test_schedule.py tests/test_adapters.py tests/test_cli.py tests/test_social_fbtt.py tests/test_social_fix1.py tests/test_social_ig.py tests/test_basics.py tests/test_writer.py tests/test_plb26b_parsers.py`: `187 passed, 33 skipped in 1.21s` (skips are Postgres-marked). No network.
- `-o addopts=""` was needed only to show the count line: the project's `addopts = "-q"` plus `-q` hides it.

## Database tests not run

None were set up (by design): `supabase/tests/pdrdt_reddit_counts_test.sql`, `supabase/tests/001_coverage_test.sql`, and `-m postgres` in `tests/test_reddit_counts.py` and `tests/test_store_freshness_takedown.py`. I read the pgTAP file against the migrations and found nothing that would fail on the server.

## Known limits of this review

- Postgres behaviour (triggers, cascade, `writer.stopped()`, `AlertBook`) was checked by reading only, not by running.
- I did not check whether the app's own takedown flow (`takedown_requests` in the app) reaches `discovery_items`. The README sends venue takedowns through `discovery takedown`.
- Reddit's current terms and rate limits were not read; I made no web calls.

## What is left or risky

- Round 2 should check fixes for findings 1 to 3, plus tests for alert resolution, generic titles, case-folded person names and a non-listing answer.
- Finding 7 (only discovery places are counted, not the `public.places` catalogue) may be a scope question for Nilay, not a code fault.

## Founder said

nothing
