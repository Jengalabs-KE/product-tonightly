Status: finished
Model and effort I ran as: sonnet (Sonnet 5.6), medium
What I did: A weekly hours read is now held for a person when any stored day (times or closed) would become "not read"
(round 1, finding 1). The queue text names the days that would be lost. Commit 993c8e457.
Files changed:
- services/venue-crawl/src/venue_crawl/load.py
- services/venue-crawl/tests/test_load.py
- services/venue-crawl/README.md
- .handover/hrsfix-fix1.md
Wiring files touched: none

Tests run and result (all in services/venue-crawl, through the heavy gate):
- Before the fix, `uv run pytest -q tests/test_load.py`: 4 failed (the new and updated tests), as expected.
- `uv run pytest tests/test_load.py tests/test_facts.py tests/test_db.py` without a database: pass,
  `106 passed, 13 skipped in 1.36s` (the 13 are the database tests).
- The same with `VENUE_CRAWL_TEST_DATABASE_URL` set to a throwaway database built from the 128 migrations: pass,
  `119 passed in 3.22s`, none skipped. The database was dropped afterwards.
- `uvx ruff check .`: pass, `All checks passed!`

Set-up note: `uv` was not on the server's PATH. I installed uv 0.9.5 with pip in a throwaway container into this run's
own folder (`~/Work/run/hrsfix-fix1-a1/uv`). `uv run` rewrote `uv.lock`; I restored it and ran with `--frozen` after.

Self-check against the brief:
- Thu-Sun stored, Mon-Wed closed and Thu only: held, no hours value, a person asked. Test
  `test_new_closed_days_never_make_up_for_stored_days_that_were_not_read`.
- Mon-Sat stored, Mon-Fri times and Sunday closed, Saturday not read: held. Test
  `test_a_closed_day_counts_as_read_and_an_unread_day_does_not`.
- Mon-Fri stored, Tue-Sat read: held, text names Monday. Test
  `test_the_same_number_of_days_on_other_days_goes_to_a_person`.
- Every stored day kept is written (day changed to closed, day added, new times). Test
  `test_a_read_that_keeps_every_stored_day_known_is_written` (three cases).
- Older stored value with missing keys or null: only the days it holds count. Test
  `test_an_older_stored_value_with_missing_keys_counts_only_the_days_it_holds`.
- First hours go in, a menu page never replaces hours, a rejected read is not queued again: the existing tests pass.
- Status finished and committed: this file. The kit pushes.

Known limits:
- The whole week is held when one stored day is lost, so new times on the other days wait for the person too.
- A person who publishes a held read stores its unread days as "not known". The queue text now names those days.
- The queue reason is still `fewer_days`, as the brief says, also when the day count is equal or higher.

What is left or risky (round 1's other findings, not fixed here):
- [minor] services/venue-crawl/src/venue_crawl/facts.py:258: a closed line about one date or one part of the venue is
  stored as the weekly answer.
- [minor] apps/api/src/modules/venue/rules.ts:232: the venue's hours editor shows an unread day as Closed, and saving
  can store it as the venue's own answer.
- [minor] services/venue-crawl/src/venue_crawl/facts.py:205: "Daily 10am-10pm, Sunday closed" gives Sunday
  10:00-22:00.
- [low] .handover/hrsfix-p1.md: its "unread day is not open" list leaves out services/trust (src/location.ts:81).
- The `venue_site` source is paused, so no live data is affected.

## Founder said
nothing
