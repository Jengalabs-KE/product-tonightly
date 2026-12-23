# pxdrill-fix1: takedown follow-ups, first fix

Status: finished
Ran as: model opus, effort medium (as the brief sets).
Branch: `claude/pxdrill-fix1-hs0irk`. It holds the pxdrill build merged with main at e75d7fa89 (main moved during the work). Two small conflicts, both sides kept: `apps/web/app/(consumer)/plans/page.tsx`, as the review says, and the new tests at the end of `apps/web/src/consumer/test/pf27fix.test.tsx`.

## Read this first

All four majors came from one part: the build took a removed venue's name off its events. That part is replaced. **The event now stays exactly as it is, name included, and only gets a tag.**

This follows Nilay's recorded words of 22 Dec 2026: "Keep it on events" and "but it can have atag or somrething to inform" (`.review/pf18-r1.md`). The builder said its own brief asked for the opposite. No later decision is in the repository, so the recorded words were followed. If Nilay did change his mind, say so before landing.

**Only staff see the tag today.** The first review of pf18 reads his words as a tag that tells people too. That needs an API field and words on web and phone. It is not built: see "Left to do".

## What changed

| Major | Fix |
| --- | --- |
| 1. The name was taken off events | Nothing writes to `public.events` any more. The name, text, place link, age limit and map point stay |
| 2. The nightly job stopped updating time and price | The tag no longer changes the event, so the job does not take it for a staff edit. A rejected request leaves nothing frozen |
| 3. Older rules lost the place link | The link stays, so video counts, ticket alerts, search, feeds and collections see the closed venue as on main |
| 4. A purge left the source's words in the tag | The tag holds two IDs and a date, no text. It is deleted when the event is hidden, so also by a purge |

- **Migration:** renamed to `20261223190000_pxdrill_01_takedown_followups.sql`. No other pushed branch uses that number (checked last thing; 160000 and 170000 went to pxrep while this was built). No other pushed branch uses that number. No migration on main is changed. A database that already ran the unlanded `20261223150000` must be rebuilt.
- **Tag:** when the nightly job drops the link to a closed venue, the tag stays.
- **Console:** the texts say the name stays. The takedown page lists an event once when it is both linked and tagged.
- **Runbooks:** both takedown runbooks say what happens now.

Minors: 5 is closed (new number). 6, 7, 8, 11 and 12 go away with the old part 6. 10 is written in the runbook. 9 and 13 are not touched (other lines).

## Tests

Database tests ran on throwaway local databases: "before" is the build's migration, "after" is this one.

| What | Before | After |
| --- | --- | --- |
| `pxdrill_takedown_followups_test.sql` (majors 1, 3, 4) | `53 ok, 13 not ok` | `66 ok, 0 not ok` |
| `pdytb_youtube_counts_test.sql` (major 3) | `43 ok, 1 not ok` | `44 ok, 0 not ok` |
| Nightly job, new test, 4 cases (major 2) | 3 of 4 failed | 4 of 4 passed |
| Console: listed once | `1 failed, 5 passed (6)` | passed, in the 114 below |

On the final merge with main e75d7fa89, database built from zero (136 migrations):

    database pxdrill_takedown_followups:             66 ok, 0 not ok
    database pdytb_youtube_counts:                   44 ok, 0 not ok
    database pf18_removed_listing_questions:         40 ok, 0 not ok
    database ps2013_takedown_drill:                  175 ok, 0 not ok
    database 001_coverage:                           1869 ok, 0 not ok
    database 005_purge_drill, 010_purge_guard:       72 ok and 25 ok, 0 not ok
    database ps212_discovery_takedown, pt28_freed_alerts:  8 ok and 34 ok, 0 not ok
    discovery test_writer.py, on Postgres:           24 passed
    console, database (queue, actions, rights, review-fixes):  Test Files 4 passed (4); Tests 118 passed (118)
    console, unit:                                   Test Files 14 passed (14); Tests 114 passed (114)
    web, pf27fix (run alone, 3 times):               Tests 49 passed (49)
    phone, pf27:                                     Test Files 1 passed (1); Tests 14 passed (14)
    typecheck console, web, phone; lint of the changed console and web files:  no errors

With the same fix, just before main moved:

    database, 43 of 67 files (takedown, purge, removal, search, alerts):  4562 ok, 0 not ok, 0 errors
    discovery test_writer.py and test_writer_live_match.py:  68 passed
    takedown drill, infra/jobs/drill:                162 passed in 6.72s
    api, removed-match and takedown-everywhere:      Tests 6 passed (6) and 2 passed (2)

One web run had a failure: `Tests 1 failed | 71 passed (72)`, "a refused refresh clears kept plans and opened links". That test is main's own and this work does not touch it. It failed once while three jobs ran at the same time, and passed 3 of 3 alone. It looks like a test that depends on timing.

The drill's tests ran directly in Python 3.12 with the pinned packages, not in the ingest image.

## Done when, line by line

- Start from the build, merge main: yes.
- Review copied to `.review/pxdrill-r1.md`: yes.
- All four majors fixed, each with a test that failed first: yes, table above.
- Every database test that passes on main passes again: the one that failed passes. 43 of the 67 files were run and pass. The other 24 were not run here, by the "just the diff" rule; the review saw them pass on the build.
- Minors only where small and in the same lines: yes.
- No migration on main changed, a number no other branch uses: yes.

## Known limits

- The nightly job takes the link to a closed venue off an event it made. That event is then found in search again and can have ticket alerts. Main does the same today. The tag stays on it. The rules could read `event_venue_tags` later.
- An event with no link and no map point gets no tag when an open place has the same name. Another spelling of the name gets no tag.
- An event written in the same instant as a removal can miss its tag until it is next saved.
- Minor 9 is open: a kept plan removed on the phone while the clean-up writes can come back.
- Not checked by hand in a real browser, on a phone or on staging. Page sizes were not measured again.

## Left to do

- A second review.
- A tag people can see, as its own row: a field on the event answers, and words such as "Venue not listed on Plansy" on web and phone.
- The merge session tests the merged result.

## Line for STATUS.md

pxdrill: takedown follow-ups, first fix done. Events at a removed venue keep the venue's name and carry a staff tag; the nightly job, search, alerts and purges work on them as on main. Next: second review, then a tag people can see.
