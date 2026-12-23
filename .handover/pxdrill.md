# pxdrill: takedown drill follow-ups

Status: finished
Ran as: the model and effort the brief sets (kind build-plus, effort medium).
Branch: `claude/pxdrill-build-3m19yd`. It merges with main as of 23 Dec 2026 (`c12aff4cd`) without a conflict. The merged result was not tested.

**Part 6 below (events at a removed venue) was replaced by the first fix: see `pxdrill-fix1.md`. The venue's name now stays.**

## Read this first: one point for Nilay

`.review/pf18-r1.md` records Nilay's words of 22 Dec 2026: "Keep it on events" and "but it can have atag or somrething to inform". That review reads them as: the venue's name STAYS on the event, with a tag that tells people. This brief asks for the opposite: a tag for staff, and the event does not go out with the name. I built what the brief says. It is not in DECISIONS.md, so please confirm it before this lands.

If Nilay wants the name to stay, a new migration can undo it: drop the three `zz_pxdrill_*` triggers and put the words back from `event_venue_tags.was`. Nothing was deleted.

## What changed

1. **The warning when a listing joins a request later.** The note "may be a removed listing: check before publishing" is now added when a listing is added to a request, and when staff hid it before the request came.
2. **Hiding many places at once is quick.** Measured on a made-up local database (20,000 places, 1,000 events, 2,000 waiting questions, 300 requests), two runs each:

   | Action | Before | After |
   | --- | --- | --- |
   | Hide 500 places | 7.0 and 8.7 s | 0.58 and 0.56 s |
   | Hide 500 places that have events | 7.3 and 6.2 s | 0.66 and 0.63 s |
   | Remove 100 places with events | 1.43 and 1.46 s | 0.95 and 0.95 s |

3. **The note says only what is true.** "may be a place staff hid" is now "may be a place that is hidden: check before publishing". A place can also be hidden because it was merged.
4. **Dates with the day first are never guessed.** Only a start that begins with the year is read. Any other one gives a question with no start and the note "start as written: 05/03/2027. Check the day and the month". The console refuses such a start and asks for the year first.
5. **Plans kept on a phone or in a browser.** The runbook's table names them. When Me or Plans opens, a listing that is gone loses its name and its pick on each kept plan. The plan and the person's own title stay. When offline, or on any other error, nothing changes.
6. **Events at a removed venue.** The event stays listed. The place link, the venue line, and the name in the title, description and organiser go. Staff see the tag "venue taken down" on the list and on the event page, with a link to the place, and can filter by it. The takedown page still lists these events after the venue is hidden. The same happens while a request holds the venue hidden. If the request is rejected, the words come back.

New migration: `20261223150000_pxdrill_01_takedown_followups.sql`, later than main's newest (`20261223130000`). It adds one table, triggers on places, events and takedown requests, and indexes on places, events, candidates, the review queue and requests. At the end it tags the events already at a removed venue, once.

## Tests

Only the changed files and those beside them, as the brief says. No full suite.

| What | Result |
| --- | --- |
| Database `pxdrill_takedown_followups` (new) | 54 of 54 |
| Database `pf18_removed_listing_questions` | 40 of 40 |
| Database `ps2013_takedown_drill` | 175 of 175 |
| Database `005_purge_drill`, `010_purge_guard`, `g3_pilot_events`, `pdebr_eventbrite_source`, `pf18_takes_of_removed_listings`, `ps212_discovery_takedown` | 72, 25, 67, 4, 13 and 8, all passed |
| Database `ps2013_album_takedown` | 8 of 8 when run alone. Its first run hit a deadlock with the console database tests, which ran at the same time in the same database |
| `bash infra/jobs/takedown-drill.sh` | `162 passed in 5.66s` |
| Discovery `test_writer.py`, `test_writer_live_match.py`, on Postgres | `64 passed in 11.92s` |
| Agents: finder, extract, router, new start test | `Tests 180 passed (180)` |
| API: submissions, ask-rungs, public-sources, pitches-candidates | `Tests 79 passed (79)` |
| Console database: queue, actions, rights, review-fixes | `Tests 116 passed (116)` |
| Console unit tests, all | `Tests 111 passed (111)` |
| Web: pf27, pf27fix, account | `Tests 68 passed (68)` |
| Phone: onboarding pf27 and save, plan | `Tests 182 passed \| 2 skipped (184)` |
| Web page sizes (`first-screen-check.mjs`) | `61 measured, 0 over 300.0 KB; biggest /plans/<id> at 300.0 KB` |
| Typecheck of agents, API, console, web, phone; lint of the changed folders | no errors |

## Done when, line by line

"Each item has a test that failed first and passes now":

1. Joins later: yes, in the database test.
2. Quick: partly. The slow times before are measured above, with a script. The timed test (500 places, 2,000 questions, limit 2.5 s) was written after the fix, so it was not seen failing.
3. The note: yes. `test_the_note_on_a_hidden_place_does_not_say_who_hid_it` fails with main's writer and passes now.
4. Dates: yes, in agents (5 failed first), API (1), console (1) and the database test.
5. Kept plans: yes, on the phone (2 failed first). On the web the first test file could not load before the code existed. The three tests that open Plans, Me and the account's plans failed first and pass now. The runbook table is text and has no test.
6. The tag: yes. In the console 3 tests failed first. In the database the tag cases could not run before, because the table did not exist.

"The hand-over lists what you did not reach": below.

## Not reached, and known limits

- The venue's name can still show in an event's ticket link, and in series and session titles. Another spelling of the name is not caught.
- An event with no place link and no map point is left alone when an open place has the same name.
- A kept plan about an event keeps the event's title as saved, even if the title names the venue.
- Staff-only copies keep the old words on purpose: `event_venue_tags.was` and `events_history`.
- A question sent by a person about an event at a removed venue has no note. The event loses the name when it is published.
- The note "may be a removed listing" is still used for one that is only hidden by an open request.
- Questions stored before this change with a slashed start are not repaired. Publishing one may still read it wrongly.
- An event written in the same instant as a removal can be missed.
- A tagged event takes on the venue's age limit. It keeps it if staff move the event to another venue.
- The biggest web page is at the 300 KB limit. The next change to `/plans/<id>` may pass it.
- The takedown drill ran in a local build of the ingest image, made without the DuckDB web extension, because the normal build could not download here.
- Not checked by hand on a real phone, in a real browser or on staging. The console pages were tested with stand-in data, and the database join they use was checked against the local API layer.

## Left to do

- Nilay confirms the point at the top.
- The merge session tests the merged result.

## Line for STATUS.md

pxdrill: takedown follow-ups built. Hiding 500 places takes 0.6 s (was 7 to 9 s), day-first dates are asked about, kept plans lose a removed listing's name, and events at a removed venue go out without its name and carry a staff tag. Open: Nilay to confirm the last one against his words of 22 Dec.
