Status: finished
Model and effort I ran as: sonnet, high
What I did: Wrote `night_batch.py`: a worker that sends waiting texts (`pending` rows) one page at a time to the reader from pex16, only 22:00-06:00, only to this machine, only while the load is low.
It reuses `Extractor.flush` and `LocalReaderBudget`; its guards sit in a budget subclass that `Extractor` asks before every page. Nothing is installed, scheduled or wired in.
Wrote 83 tests with made-up page texts and a fake model address (injected clock, sleep, load reader and transport).
Files changed:
- services/discovery/src/discovery/night_batch.py (new)
- services/discovery/tests/test_night_batch.py (new)
- .handover/pbp31-build.md
Wiring files touched: none (`extract.py`, `budget.py`, `schedule.py`, `config.py`, `cli.py`, `store.py` are imported and unchanged)
Tests run and result:
- `cd services/discovery && uv run pytest`: pass. `537 passed, 82 skipped in 8.37s` (run on the final code).
- `uv run pytest tests/test_night_batch.py`: pass. `83 passed in 0.92s` (run after the last edit: default rest 30 s, one unused import removed).
- The 82 skips: 42 are marked `postgres` (no `DISCOVERY_TEST_DATABASE_URL` here); the rest are the `make_store` Postgres variants that skip the same way. None are in `test_night_batch.py`.
- No Docker or database was available, so no Postgres run. The worker uses only the same SQL as pex16's `Extractor` and `budget.local_pages_sent`.
Self-check against the brief:
- Nothing at 21:59 or 06:00; sent at 22:00, 23:59, 00:00, 05:59: `test_window_cases` (7 cases) plus `test_window_follows_the_server_zone_not_the_clocks_zone` (18:59 UTC no, 19:00 UTC yes) and `test_a_run_started_outside_the_window...`.
- A page that cannot finish before 06:00 is not started: `test_a_page_that_could_not_finish_before_six_is_not_started` (05:59:29 sends; 05:59:30, :45, :59 do not; the rule is strict: it must end BEFORE 06:00) and `test_a_run_stops_when_the_window_closes` (210 pages of 120 s, then stops by itself).
- High or unreadable load sends nothing; load drops, worker goes on: `test_high_or_unreadable_load_sends_nothing` (None, NaN, inf, negative, text, bool, 0.71, 1.5, 40), `test_a_load_reader_that_raises...`, `test_when_the_load_drops_the_worker_goes_on` (waits twice, then sends 3, load read before each page), `test_a_load_that_stays_high_waits_inside_the_window_and_stops_with_it`.
- Load rising between two pages stops the second: `test_load_that_rises_between_two_pages_stops_the_second`, `test_a_stop_for_load_and_a_restart...`.
- Never more than one request in flight: `test_never_more_than_one_request_in_flight` (fake transport counts overlap), `test_a_second_worker_cannot_send_while_a_page_is_in_flight` (a second worker looking during a page finds the lock taken), `test_one_page_per_flush_even_with_many_waiting`.
- After a stop, restart or crash mid-page nothing answered or interrupted is sent again: `test_a_restart_after_a_full_night...`, `test_a_stop_and_a_restart_read_every_page_exactly_once`, `test_a_crash_in_the_middle_of_a_page...` (the cut-off page ends `failed`, never resent), `test_a_page_the_server_did_not_answer_is_asked_again_and_counts_once`.
- Held tick lock: nothing sent until free: `test_a_held_tick_lock_means_nothing_is_sent_until_it_is_free` (waits 3 times, then sends), `test_a_worker_gives_the_lock_back_between_pages` (taken during a page, free during each rest and after), `test_the_lock_is_free_again_after_a_crash`.
- Non-loopback address, including one in `own_hosts`, gets nothing, zero spend on and off: `test_a_host_listed_in_own_hosts_gets_nothing` (both settings), `test_any_other_address_sends_nothing` (paid host, LAN IP, listed host, login in URL, ftp, junk; both settings), `test_the_address_is_checked_again_before_every_page`, `test_a_reader_that_is_not_a_free_reader...`. This machine (127.0.0.1, localhost, ::1) is sent to: `test_this_machine_is_sent_to`.
- No endpoint: nothing sent, rows stay pending, lock file not even created: `test_no_endpoint_means_nothing_is_sent...`, `test_main_with_no_endpoint_does_nothing_and_does_not_open_the_store`.
- Nightly cap holds across restarts: `test_the_nightly_page_cap_holds_across_restarts`, `..._counts_a_page_a_crash_cut_off`, `..._starts_again_the_next_night`, `..._counted_across_midnight_as_one_night`, `test_pages_sent_by_the_tick_after_midnight_count_against_the_workers_cap`.
- Full discovery tests pass: see above. Hand-over says `Status: finished` and is pushed.
Window time zone: the same rule as the tick. `night_schedule(tz)` builds a `schedule.ScheduleConfig` with the window 22:00-06:00; `tz` is the city file's `[schedule] server_timezone` (`NightBatch.from_city`), or the machine's own zone when none is set. Night and bounds come from `ScheduleConfig.night_of` / `window_bounds`.
Known limits:
- Page cap shared with the tick's 00:00-06:00 sends: both count the rows marked `local-` since their own window start. The worker counts from 22:00, so it sees everything the tick sent after midnight (tested). The tick counts from 00:00, so it does NOT see pages the worker sent between 22:00 and 24:00. On a night when both run, up to twice the cap can go (cap before midnight from the worker, cap again from the tick). Fix needs a change in `schedule.py` (see below).
- A tick that comes while a page is out finds the lock taken and exits ("still running"); it tries again 15 minutes later. The worker rests 30 s after each page (`DEFAULT_REST_SECONDS`, `--rest-seconds`) so the lock is free for part of every cycle, but a tick can still miss. With a 60 s page and 30 s rest roughly one tick in three lands on a free lock.
- The load limit (default 0.7 per CPU, 1-minute average, `--max-load`) counts the model's own work too, so a model that fills the CPUs for a minute makes the worker pause itself for a while after a page. That is a safe way to fail, but it lowers throughput; the limit may need tuning once a model really runs (`pex83`).
- `localhost` is trusted as this machine (the same rule as pex16); a changed hosts file could point it elsewhere.
- The worker stops, not waits, when the queue is empty, the cap is full, the address is refused, there is no endpoint, or the model server gives no answer 3 times in a row (the same 3 as the tick). Texts queued later in the night wait for the tick or the next run. It also stops when started outside 22:00-06:00; it does not sleep until 22:00 (a service wrapper would start it).
- A page the server never answered is asked again later the same night without taking another place under the cap (pex16's rule) and goes after pages never tried.
- No Postgres run (no database here).
What is left or risky:
- Suggested change in `services/discovery/src/discovery/schedule.py`, `Scheduler._flush_model` (not made, off limits): count the local reader's pages for the tick from 22:00 of the evening before its window, not from 00:00. For example, pass `window[0] - timedelta(hours=2)` as the start to `local_reader_budget`, or give `local_reader_budget` a `since` argument in `budget.py`. That makes the nightly cap one cap across the worker and the tick.
- Nothing is installed, scheduled or switched on: no cron line, service file, CLI command or model. `python -m discovery.night_batch --city nairobi --db <file or --database-url>` runs one night by hand and prints a one-line summary; with no `[reader.local]` endpoint it prints why it is off and does not open the store.
- Starting it for real, and picking the load limit and rest, are Nilay's decisions, after the model is installed (`pex83`).

## Founder said
nothing
