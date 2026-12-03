Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium

What I did: fixed finding 1 of `.review/pex16-r1.md`. A page the model server gives no answer for now goes back to
waiting; 3 in a row stop the reader for the tick; one alert stays open until the server answers. Tests were written
first and failed (16) before the fix.

Files changed:
- `services/discovery/src/discovery/extract.py`: `ExtractionResult.no_answer`, `LOCAL_NO_ANSWERS_IN_A_ROW`,
  `read_one`, `_flush_local`.
- `services/discovery/src/discovery/monitor.py`: `local_reader_alert`, one docstring line.
- `services/discovery/src/discovery/schedule.py`
- `services/discovery/README.md`: one sentence.
- `services/discovery/tests/test_extract_local.py`
- `.handover/pex16-fix1.md`
Wiring files touched: `schedule.py` (`_flush_model` calls `local_reader_alert`; the tick lists the alert).

Alert: key `local_reader_silent:<city>`, kind `local_reader_silent`, severity `warn`. `discovery_alerts.kind` is free
text in the migration, so a new kind needs no migration.

Tests changed that existed before:
- `test_a_slow_or_failing_endpoint_fails_that_page_and_the_night_goes_on`, renamed to `..._leaves_that_page_...`:
  time-out, refusal, other exception and 503 now leave the row `pending`, not `failed`. I moved the redirect to third
  place so three no-answers do not come in a row and all six pages are still sent. The "next tick does not ask again"
  check is gone, because those pages are now meant to be asked again.
- The test helper `sqlite_scheduler` now also makes a `discovery_alerts` table.

Tests run and result (with the virtualenv Nilay allowed, in place of `uv run`; through the heavy gate):
- From `services/discovery`, `PYTHONPATH=src timeout 900 heavy -- <b26lite-disc-a1 venv>/bin/python -m pytest
  tests/test_extract_local.py tests/test_schedule.py`: pass, `96 passed, 10 skipped in 5.04s`.
  All 10 skips are database tests (no `DISCOVERY_TEST_DATABASE_URL`).
- The same with no file named (whole discovery suite): pass, `384 passed, 82 skipped in 13.92s`.
- Not run: database tests, `pnpm check`, `pnpm test`, any GitHub Action.

Self-check against the brief:
- Server refuses, 30 queued, cap 20: 3 sent, all pending, none failed:
  `test_a_server_that_refuses_gets_three_pages_a_tick_and_none_fails`.
- Time-out, other exception, 503 keep the row pending with mark and text:
  `test_no_answer_puts_the_row_back_with_its_mark_and_text` (3 cases).
- Server back, pages read within the cap: `test_pages_put_back_are_read_when_the_server_returns_within_the_cap`.
- 4xx, redirect, not JSON, wrong shape stay failed: `test_an_answer_that_cannot_be_used_still_fails_the_page`
  (400, 404, 302, not JSON, wrong shape).
- A good answer resets the count: `test_a_good_answer_resets_the_count_of_no_answers`.
- Three always-slow pages do not stop the rest: `test_three_pages_that_always_time_out_do_not_starve_the_rest`.
- Cap of different pages per night: `test_no_night_sends_more_than_the_cap_of_different_pages` (same night, and two
  nights).
- One alert, resolved after an answer: `test_one_alert_while_the_server_gives_no_answer_and_it_clears_on_an_answer`.
- No file outside the list: `git diff --stat origin/oracle/pex16...HEAD` shows only the six files above.
- Hand-over finished: this file, committed. Not pushed: this session never pushes.

Known limits:
- A page put back may be sent again the same night even when the cap is full, because it already holds a place. So the
  cap limits different pages, not calls. Calls stay bounded by the window and by 3 no-answers a tick (a server that
  stays down gets up to 3 calls every tick all night).
- Pages never tried always go first. If more new pages than the cap arrive every night, a page put back may wait
  until it expires at 14 days.
- The alert is raised when the reader stops after 3 in a row, or when a tick had no-answers and no answer at all. One
  slow page among good ones raises nothing.
- If the reader is switched off while the alert is open, nothing resolves it.
- A server that answers 4xx to everything (wrong address or model name) still fails pages, as the brief asks.
- `budget.py` is outside my list, so `_flush_local` asks the allowance for a put-back page by setting `sent` to 0 for
  that one call. A parameter on `LocalReaderBudget.refusal` would be tidier.
- The expiry can delete a waiting row tried tonight, which lowers the night's count (finding 6, not fixed).
- The database tests, including the whole-tick one, have not run.

What is left or risky: the round 2 review. Findings 2 to 15 are not fixed.

## Founder said
- 2026-12-03 21:18 UTC: "use that venv"
  What I changed because of it: the tests ran with the virtualenv at
  `/home/ubuntu/Work/state/wt/b26lite-disc-a1/services/discovery/.venv` in place of `uv run pytest`. This lifted the
  earlier `blocked` (no `uv` on this server).
