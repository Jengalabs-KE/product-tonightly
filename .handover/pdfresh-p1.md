# pdfresh-p1: event re-checks never more than hourly

Status: finished
Run: pdfresh-p1-a1. Model: claude-sonnet-5-6, effort medium. Branch oracle/pdfresh-p1-a1, not pushed.

## Founder said
(nothing)

## In short
The three faults in the re-check job (pex06 check 2, #2 and #3) are fixed. The re-check job now asks for a page at most once an hour.
**One gap is left:** the nightly discovery read does not know what the re-check asked for, so the two together can still read one page twice within an hour. Fixing it needs files outside this part (see "Not covered").

## What changed
All in `services/discovery/src/discovery/freshness.py`. `adapters/jsonld.py` and `fetch.py` did not need a change.

| Commit | Item | Change |
|---|---|---|
| 6a6a61de6 | Network error | Next try is an hour on, not the next 15-minute tick. Also covers an Eventbrite API error, a pushback and an unreadable robots.txt. The failed try is logged in `discovery_rechecks` (no HTTP status), so the weekend check does not ask again either. A spent page budget or a resting host asked nothing, so those stay as before. |
| 88419eb3d | Weekend check | Waits until an hour after the last look. It is put off, not dropped. |
| 760a205b0 | Shared page | One read serves every item on that page, due or not (`#part` ignored). A page asked for in the last hour is not asked again. A business or "opens on" mark minutes away waits out the hour. |

No new table, column or migration.

**Cancellations:** on a shared page, every event now sees the change at the first read, so as fast as before or faster. Two cases are slower, both required by the order: after a failed request the retry is an hour on instead of 15 minutes; a mark less than an hour ahead waits out the hour.

## Tests
New file `services/discovery/tests/test_recheck_hourly.py`. Each item's tests failed before its fix:
- item 1: `2 failed` (the failing page was asked every 15 minutes);
- item 2: `1 failed` (`weekend_prewarm_due` was true 15 minutes after a look);
- item 3: `4 failed` (one read per event; a shared page's cancellation not seen by the far event; a business mark 15 minutes on; the week-long run).

Final run, on SQLite and on a throwaway Postgres built from this branch's migrations (dropped afterwards):
`300 passed in 44.18s`
Files: test_recheck_hourly, test_store_freshness_takedown, test_clearance_rechecks, test_eventbrite_rechecks, test_eventbrite, test_schedule, test_b26lite, test_review_regressions, test_ps206_event_sources.

`fastsetup db create` refuses this repo, so the database was made with `apps/api/scripts/test-db.sh`. `uv` is not on the server, so it was installed into the run folder.

## Done when
- **"With a made-up clock over a full week, no page is asked for twice within an hour on any path, a failing site included":** met for every path of the re-check job: `test_no_page_is_asked_twice_within_an_hour_over_a_week_on_any_path` (shared page, failing shared page, weekend event, business event) and `test_a_failing_site_is_asked_at_most_hourly_for_a_week`. Not met across the re-check and the other jobs (below).
- **"The tests for cancelled and moved events still pass":** yes, in the 300 above (`test_recheck_job_cancel_sold_out_and_moved` and the Eventbrite re-check tests).

## Not covered
1. **Nightly read after a re-check.** `pages.py` and the pipeline do not look at `discovery_rechecks`. If the re-check reads a page and the night's run reads the same seed page under an hour later, that is two requests. Inside one tick the fetcher's cache usually makes it one, but not when the nightly read got a "not modified" answer. A fix belongs in `pages.py`.
2. **Weekly top-300 place re-check** (`toprecheck.py`) does not look at the log before it asks. The re-check job does see its successful reads. It reads places, not events.
3. A command run by hand (`discovery run`) is not held to the hour.
4. `robots.txt` is read once per tick for each site, as before. It is not an event page.

## Found, not changed
- **Worth a follow-up before partner emails:** `detect_event_status` takes the first event in a page's markup. On a page listing several events, one event's cancelled or sold-out status is given to all of them. This was already so, but with one read for all it now happens at once instead of at each event's own next check. A cancellation hides an event from the feeds. A fix would match each event by title and start time.
- A 500 answer is read as "scheduled", so a cancelled or sold-out event on a failing page can be flipped back (sold out) or queued for a person (cancelled).

## For the orchestrator
- `main` is 45 commits ahead of this branch's base. It has not changed `freshness.py`. It has changed other discovery tests: with a copy of `main`'s service plus this `freshness.py`, the new file, test_store_freshness_takedown and test_schedule gave `21 passed, 31 skipped` (skips are Postgres; no database given).
- **STATUS.md line:** "pdfresh: the event re-check asks for a page at most once an hour (failing sites, weekend check, pages with several events). The nightly read is not yet held to the same hour."
- **docs/OPEN-ITEMS.md:** delete the rows "pex06 check 2, #2" and "#3". Add:
  - `services/discovery/src/discovery/pages.py` | The nightly read and the top-300 re-check can ask for a page less than an hour after the event re-check did. | minor
  - `services/discovery/src/discovery/freshness.py` (`detect_event_status`) | On a page with several events, the first event's status is applied to all of them. | major (my rating: it can hide a live event)
  - `services/discovery/src/discovery/freshness.py` (`detect_event_status`) | A 500 answer reads as "scheduled". | minor
