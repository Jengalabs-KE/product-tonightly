Round: 2
Findings: 6
Blockers: 0
Majors: 2

Reviewed: `git diff 76cfb9e5ca...oracle/pdfresh` (1a48e1c45) and the three fix commits. Reviewer: a fresh session that wrote none of it. Model Opus 5.6, effort high.
All paths are in `services/discovery/src/discovery/`. "Old" is the base, 76cfb9e5ca. Inputs are made up: the job ran every 15 minutes on a made-up clock from Thursday 09:00, with no network. Event a starts Thursday 19:00.
The hourly limit itself now holds on every re-check input I tried. Both majors are about what is read from a page, not how often.

## Findings

1. [major] freshness.py:148 **On a page with several events in its markup, a real cancellation or new date is now missed without a word.** This comes from the fix for round 1 finding 2.
   - The event's node must have exactly the stored name and start. If none has, the status stays and the event is still marked as freshly checked.
   - Inputs, each with the event's node first and one other event on the page, read 5 times from 09:00 to 18:00. New code: "scheduled" and live every time. Old code: right every time.
     - New date: `EventRescheduled`, the new `startDate`, the old one in `previousStartDate` (the schema.org way). Old: moved, waiting for a person.
     - Name now "CANCELLED: Show a". Old: cancelled.
     - Title over 90 letters, which our import shortens. Old: cancelled.
     - Page says 19:30, we stored 19:00. Old: cancelled.
     - Date written "Thu 03 Dec 2026 07:00 PM", which the Ticketsasa reader converts at import and this check does not. Old: cancelled.
     - The same event twice in the markup, the first copy with no status. Old: cancelled.
   - The fix hand-over names most of these as known limits. They are rated major because main gets them right today and people would go to a dead event. With one event in the markup, the new-date and "CANCELLED:" inputs still work.
   - Fix: widen `_is_about`. Accept `previousStartDate`; compare names after dropping status words and using `short_title`; read the Ticketsasa date; accept the same name on the same day when only one node fits. Take the status from every matching node, not just the first. Add these inputs as tests.
2. [major] freshness.py:158 **Round 1 finding 2 is still there for pages without markup: one cancelled show cancels them all.**
   - Input: a page with words only: "Show a. This show has been cancelled. Show b. Tickets on sale. Show c." a is tonight and due; b (in 6 days) and c (in 20 days) are not due.
   - Result after one tick: a, b and c are all "cancelled". Old code: only a.
   - The notice comes down after 10 hours. Five days on, b and c are "pending", out of the feeds until a person acts. Old code: both live and right.
   - The fix covers markup only; its hand-over says so. Old code can also misread b, but only if b's own check falls while the notice is up.
   - Fix: when the page has no event markup and the event is not due, return None (keep 404 and 410 as they are). It then waits for its own check, as in old code. `test_a_cancellation_on_a_shared_page_is_seen_as_fast_as_before` expects the far event to be cancelled too, so that line changes.
3. [minor] freshness.py:153 **A sold-out event that is back on sale stays "sold out" on a page with several events.**
   - Input: a's node has no `eventStatus` (it is optional) and its offer goes from `SoldOut` to `InStock`; one other event on the page. Eight hours later: still sold out. Old code: back on sale.
   - Fix: in `_node_status`, read an offer that is in stock as "scheduled".
4. [minor] freshness.py:344 **One 500 answer still resets every event on the page** (round 1 finding 4, not in the fix's task).
   - Input: x is cancelled and not due, a is due, the page answers 500 once. Result: x is "scheduled" and waits for a person. Old code: x unchanged. Fix: treat 5xx as no answer.
5. [minor] freshness.py:330 **After a redirect on the day itself, the event is not looked at again before it starts.**
   - Input: event Saturday 19:00; the page redirects off the cleared list from Friday 13:00 to Saturday 13:00, then says cancelled. Result: never seen. Old code: the same, so not a new fault.
   - Fix: for an event that starts within a day, look again after an hour; the page log keeps the limit.
6. [minor] freshness.py:255 **Round 1 findings 5 to 8 are still open, and are not in `docs/OPEN-ITEMS.md`.**
   - Checked by reading: that code is unchanged. They are the failing Eventbrite API, the night's read, the hour counted from the start of the run, and one page spelled several ways. Fix: add the lines the fix hand-over already wrote.

## The three majors of round 1

| Round 1 | Result | Its input again | Two inputs of my own |
|---|---|---|---|
| 1. Redirect off the cleared list | Fixed | Two days: 25 requests, 0 under an hour (old: 97 and 94). Three events in one hour: 1 request (old: 3) | Two hops, two weekend events, one link with `#sun`, three days: 30 requests, 0 too soon (old: 188 and 183). Redirect for one day, then back: 0 too soon, but see finding 5 |
| 2. One cancelled event cancels all | Fixed for markup only | a cancelled, b and c scheduled and live, also five days on | Words only: not fixed (finding 2). New date on a page with two events: now missed (finding 1) |
| 3. An open venue pulled again and again | Fixed | One day: pulled 0 times | Venue due, three events, six days: pulled once, as in old code. Venue due 15 minutes after the event's read: queued once at 10:15, as in old code |

## Merge and tests

- Merge: clean with today's `origin/main` (40d5c1d1a), no conflicts. Only `freshness.py`, three test files, hand-overs and the round 1 report change.
- Branch, the 10 files named in the fix hand-over, SQLite and Postgres: 322 passed, 0 skipped, 0 failed. The 88 tests skipped before all ran.
- Merged code, same 10 files, database built from the merged migrations: 327 passed, 0 skipped, 0 failed.
- An earlier merged run had 16 failures in `test_schedule.py`. My database then lacked main's 15 newer migrations; with them, all pass.
- No test covers findings 1 to 3. The throw-away database `tonightly_pdfresh_rev2` is dropped.

Tests: pass
Verdict: fix needed
