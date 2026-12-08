Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: `_hide_blocked` no longer sends SQL `like` on `payload`. It reads `id, payload` of rows not taken down and matches in Python with `norm_url` and `_under_url`, as `Store.takedown(url=...)` does.
It still calls `takedown` only when a stored visible item matches, so a page with nothing stored adds no takedown record and no opt-out URL.
Added tests (new file) and a README sentence.

Files changed: services/scrapers/meetup/src/scrape_meetup/job.py, services/scrapers/meetup/README.md, services/scrapers/meetup/tests/test_hide_blocked.py (new), .handover/pdmtp-fix2.md
Wiring files touched: none (store.py not changed; job.py imports the existing `_under_url` and `norm_url`)

| Finding | Change | Test |
|---|---|---|
| 1 [major] jsonb `like` crash on Postgres | match in Python, no SQL on payload content | `test_hide_blocked_sends_no_like_on_payload` (fails on old code), `test_organiser_path_on_postgres_hides_stored_event_without_error` (owed) |
| 2 [minor] trailing slash / case | compare with `norm_url` + `_under_url` | `test_trailing_slash_difference_still_hides` (both ways; fails on old code), `test_case_difference_in_host_still_hides` |
| Event 12 vs 123 | path-segment rule | `test_event_12_does_not_hide_event_123` |
| Nothing stored | no takedown, no opt-out | `test_blocked_page_with_nothing_stored_adds_no_takedown_or_optout` |
| Dry run | early return kept | `test_dry_run_changes_nothing`, `test_organiser_dry_run_changes_nothing` |

Tests run and result: in services/scrapers/meetup, `uv run pytest`: pass, "76 passed, 1 skipped in 4.79s" (the skip is the Postgres test). `uv.lock` unchanged. store.py not changed, so the discovery tests were not run.
Database tests owed (server gate): `test_organiser_path_on_postgres_hides_stored_event_without_error` in services/scrapers/meetup/tests/test_hide_blocked.py; run with DISCOVERY_TEST_DATABASE_URL set. It was not run here (no Postgres).
Self-check against the brief:
- No SQL `like` on payload: the recording-connection test fails on old code, passes now.
- Organiser test unchanged and passing (in the 76 passed).
- Postgres: the new test exists, skipped here; the code path no longer uses SQL on jsonb. Owed.
- 12 vs 12/ both ways, 12 vs 123, nothing stored: new tests; the first fails on old code.
- Dry run: existing and new tests.
- Organiser name in no report or table: existing assertions in the organiser test.
- No file outside the list: `git status` shows only the files above.
Known limits: the Postgres test has not run. It also assumes `row["payload"]` is a str or an already-decoded dict (both handled).
What is left or risky: nothing. Findings 3 and 4 of round 2 left alone as asked.

## Founder said
nothing
