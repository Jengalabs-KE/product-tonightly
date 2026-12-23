Round: 1
Findings: 8
Blockers: 0
Majors: 3

Reviewed: `git diff 76cfb9e5ca...oracle/pdfresh` (b50043cf8). Reviewer: a fresh session that did not write this. Model Opus 5.6, effort high.
Paths below are in `services/discovery/src/discovery/`. "Old" is the base, 76cfb9e5ca. All inputs are made up; the job ran every 15 minutes on a made-up clock, with no network.

## Findings

1. [major] freshness.py:291 **A page that redirects off the cleared list is still asked every 15 minutes.**
   - Input: a Saturday event whose only source is a cleared venue page. The page answers 301 to a site that is not cleared. Clock from Thursday 09:00 to Saturday 09:00.
   - Result: 97 requests, 94 of them under an hour after the one before. Old code: the same 97 and 94.
   - Why: the request is made, but this branch does not log it. The weekend check ignores `next_check_at`, so it asks again at every tick on Thursday and Friday afternoon.
   - Also: three events sharing that page, due 15 minutes apart, asked it 3 times in 30 minutes.
   - The hand-over says "met for every path of the re-check job". This path does not meet it. No venue site is cleared today, so it cannot happen until one is.
   - Fix: in this branch set `asked[page] = asked[item.id] = now` and call `record_recheck` with no status, as `not_answered` does. Keep the next check at one day. Add this input as a test.
2. [major] freshness.py:311 with :107 **One cancelled event now cancels every event on the same page, at once.**
   - Input: a page whose markup lists Show a (tonight, cancelled), Show b (in 6 days, scheduled) and Show c (in 20 days, scheduled). Only a is due.
   - Result after one tick: a, b and c are all "cancelled". Old code: a cancelled, b and c still scheduled.
   - Six days on, with a long gone from the page, b and c are "pending", waiting for a person. Old code: both live and right.
   - Why: `detect_event_status` reads only the first event in the markup. That fault is older, and the hand-over names it. But old code used the answer only for events that were due; the new sharing gives it to all of them, so events that were right are now wrong. Rated major, not blocker, because the fault under it is older and no source is on.
   - Fix: when the markup holds more than one event, use the one whose name and start match the item. If none matches, leave the item's status alone.
3. [major] freshness.py:311 **An open venue that shares its page with an event is pulled from the feeds again and again.**
   - Input: a venue's home page says "The rooftop bar is temporarily closed. Live music in the garden tonight." An event tonight links to that page. The venue's own check is 6 days away. Staff approve the venue 5 minutes after each time it is queued.
   - Result: the venue went back to "pending" at 09:00, 12:00, 13:00, 14:00, 15:00, 16:00, 17:00 and 18:00. Old code: not once.
   - Why: sharing includes places that are not due. A place's status never changes by itself, so the same words queue it again on every read and undo the staff decision.
   - Fix: share the answer with events only, and with places only when they are due themselves.
4. [minor] freshness.py:309 **One 500 answer now resets every event on the page.**
   - Input: a shared page answers 500 once. Event x is cancelled and event y is sold out; neither is due.
   - Result: x becomes "scheduled" and waits for a person; y shows as on sale. Old code: neither changed.
   - A 500 read as "scheduled" is an older fault that the hand-over names; sharing spreads it. Fix: treat 5xx as no answer (`not_answered`).
5. [minor] freshness.py:252 **The Eventbrite API is still asked every 15 minutes when it fails and the event's other source cannot be read.**
   - Input: a merged event, the API timing out, clock over one day. Other source opted out: 96 calls, 95 under an hour apart. Other source not cleared: 49 calls, 47 under an hour apart. Old code: the same.
   - The hand-over says an Eventbrite API error is covered. That holds only when the event has no other page. Eventbrite is off today.
   - Fix: log the failed API call before moving to the other source, and do not call the API for an item logged in the last hour.
6. [minor] pages.py (`PageStates._read`) **The night's read can ask for a page minutes after the re-check did.**
   - Input: re-check on Friday 09:00, night read at 09:15, same venue page. Result: two requests 15 minutes apart, also with today's main merged in.
   - The hand-over says so openly. Partners are told "nightly, and each event up to hourly", so that promise holds. The order's "on any path" does not. Fix: a follow-up in `pages.py`, which this part was not asked to touch.
7. [minor] freshness.py:211 **The hour is counted from the start of the run, not from the request.**
   - Input: a page asked last in a slow run, then first in the run an hour later. Result: 52 minutes between the two real requests. Old code: the same.
   - A run may last 10 minutes, so the gap can shrink by about that much. Fix: log the real time of the request.
8. [low] freshness.py:173 and :181 **Two small gaps in how the page log is used.**
   - One page written four ways (capital letters in the host, `:443`, a slash at the end) is asked four times in one tick. Fix: lower-case the host and drop the default port, as `pages.url_key` partly does. Leave the slash alone, since it can be another page.
   - The new look-up by `checked_at` has no index, so it reads the whole log at every tick, and the log only grows. Fix: an index on `checked_at`, in a later migration.

## The brief, point by point

| Point | Result | Input used |
|---|---|---|
| A failing site waits an hour | Done for time-outs, 403, 404 and 500 | Three events on one page, one week. Time-out: 168 requests, 0 under an hour (old: 1,332 and 1,331). 500 and 404: 0 (old: 95 each). Not done for findings 1 and 5 |
| The weekend check waits an hour after a look | Done, except finding 1 | The same week, Thursday and Friday included |
| One read for a page with several events | Done, but the shared answer is wrong for some of them (findings 2 to 4) | The same week, one link with `#g` |
| A cancellation is seen as fast as now | Done | Event 5 hours away, cancelled at 10:15: seen at 11:00 in old and new code |
| No page twice in an hour, on any path, for a week | Not met | Findings 1, 6 and 7 |
| Tests for cancelled and moved events pass | Done | `test_store_freshness_takedown.py`, `test_eventbrite_rechecks.py` |
| Only the named files changed | Done | `freshness.py`, one new test file, the hand-over |

Merge: clean with today's `origin/main` (`git merge-tree`, no conflicts). The re-check tests on that merged code: 63 passed, 59 skipped (the skipped ones need Postgres).
Test runs, on SQLite and a throwaway Postgres: 117 passed (6 re-check files) and 349 passed (6 neighbouring files). The new test file on the old code: 7 failed, 6 skipped, so every new test does fail without the change. No test covers findings 1 to 3.

Tests: pass
Verdict: fix needed
