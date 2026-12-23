Status: finished
Model and effort I ran as: Sonnet 5.6 (claude-sonnet-5-6), medium
What I did: fixed the 3 majors of review round 1, one commit each, each with tests that failed first.
A redirect off the cleared list now counts as a request; an event on a shared page takes only its own markup;
a venue takes a shared read only when it is due itself.
Files changed:
- services/discovery/src/discovery/freshness.py
- services/discovery/tests/test_clearance_rechecks.py (2 new tests)
- services/discovery/tests/test_recheck_shared_pages.py (new, 9 tests)
- .handover/pdfresh-fix1.md (new)
Wiring files touched: none

## Tests run and result
In `services/discovery`, after all three fixes, through `~/Work/state/week-orch/after-landing.sh`:

`uv run pytest tests/test_recheck_hourly.py tests/test_store_freshness_takedown.py tests/test_clearance_rechecks.py tests/test_eventbrite_rechecks.py tests/test_eventbrite.py tests/test_schedule.py tests/test_b26lite.py tests/test_review_regressions.py tests/test_ps206_event_sources.py tests/test_recheck_shared_pages.py -p no:cacheprovider`

Pass: `234 passed, 88 skipped in 6.80s`. The 88 skipped need Postgres; no database was set, so the fixes were not run on Postgres.

Seen failing before the fix: both redirect tests (94 gaps under an hour; 3 requests instead of 1), 3 of the first
multi-event tests, and the venue test. The multi-event tests added or changed after that first run (page words for
silent nodes, a matching node that is not first) were not run on the old code.

`uv` was not on the PATH. I copied the binary from another run's folder (`~/Work/run/pdseed-p1-a1/uv/bin/uv`) into
my own run folder and used that.

## Self-check against the brief ("Done when")
1. Redirecting page, Thursday to Saturday, never twice within an hour: `test_a_redirect_off_the_cleared_list_is_asked_at_most_hourly_over_a_weekend` passes.
2. Three events on it, one request in the hour: `test_three_events_on_a_redirecting_page_bring_one_request_in_an_hour` passes.
3. a cancelled, b and c untouched, also after a has left: `test_one_cancelled_show_does_not_cancel_the_others_on_its_page` passes.
4. No node matches, status left alone: `test_a_page_with_no_matching_node_leaves_the_status_alone` passes.
5. Page-wide "cancelled" does not change a node that says scheduled: `test_page_words_are_not_applied_to_a_page_with_several_events` passes (also `test_page_words_do_not_fill_in_for_a_node_that_says_nothing`).
6. Not-due event, one node for another show: `test_a_borrowed_read_ignores_the_one_node_of_another_show` passes.
7. Matching cancelled node, due or not, first read: `test_a_matching_cancelled_node_cancels_at_the_first_read_due_or_not` and `test_a_borrowed_read_takes_the_one_node_that_is_its_own` pass.
8. Venue not due stays live over a day, due venue still queued: `test_an_event_on_its_home_page_does_not_keep_pulling_a_venue` and `test_a_venue_that_is_due_is_still_queued_from_a_shared_page` pass.
9. Existing re-check tests pass unchanged: the run above (I only added to `test_clearance_rechecks.py`).
10. This hand-over says `Status: finished` and is committed; the orchestrator pushes.

## Known limits
- A rescheduled event on a page with several events is missed when its markup carries the new `startDate`: no node
  matches the stored start. Matching `previousStartDate` too would close it; the brief did not ask for it.
- A match needs the same normalised name and the exact start. A title we shortened or cleaned at import, or a time
  the page states differently, means a cancellation on a multi-event page is not applied, with no notice.
- The same event written twice in a page's markup counts as several events, so page words are not applied.
- `norm_name` drops non-Latin letters, so two names that differ only in those, at the same start, look the same.
- A due event on a page with one event node still takes that node's status even if it is another show's (unchanged,
  as the brief asks). After a has left a page where only b remains, a due, cancelled a would be queued for a person.
- A redirecting page is still asked hourly on Thursday and Friday afternoons by the weekend check (never more often).

## What is left or risky
`docs/OPEN-ITEMS.md` lines (not added there):
- pdfresh r1 #4 (minor): a 500 on a re-check is read as "scheduled", and one such answer now resets every event on the page; treat 5xx as no answer.
- pdfresh r1 #5 (minor): a failing Eventbrite API is still asked every 15 minutes when the event's other source cannot be read; log the failed call and wait an hour.
- pdfresh r1 #6 (minor): the night's read in `pages.py` can ask for a page minutes after the re-check did.
- pdfresh r1 #7 (minor): the hour is counted from the run's start, not the request, so the real gap can be about 10 minutes short.
- pdfresh r1 #8 (low): one page spelled four ways is asked four times in a tick; the `checked_at` look-up has no index.

Also:
- On a shared page with no event markup, one event's words still reach all of them.
- A cancellation shown only as page text on a multi-event page is not applied.

## Founder said
Typed into this session, 2026-12-23 13:19 EAT (time recorded; the message names itself as from the orchestrator), word for word:

> Orchestrator (order 56): landing tests go first today. Let your present test finish. From your next heavy test on, run it as: ~/Work/state/week-orch/after-landing.sh -- COMMAND (same command after the --; it waits until no landing test waits and a place is free, then runs it through bin/heavy). Skip no test. Run it in the background if it may wait long.

Changed because of it: every heavy test from 13:19 on ran through `after-landing.sh`.
