Round: 1
Findings: 13
Blockers: 0
Majors: 4
Minors: 9
Tests: fail
1. [major, Nilay decides] supabase/migrations/20261223150000_pxdrill_01_takedown_followups.sql:86-283. The branch takes a removed venue's name off its events. The recorded founder's words of 22 Dec 2026 say the opposite: "Keep it on events" and "but it can have atag or somrething to inform" (`.review/pf18-r1.md:44`, `.review/pf18-c1.md:41`). The builder says so too, at the top of the hand-over. No later decision is in the repository. Smallest fix: ask Nilay before this part lands. Parts 1 to 5 of the work do not depend on it and can land alone.
2. [major] supabase/migrations/20261223150000_pxdrill_01_takedown_followups.sql:219-224, with services/discovery/src/discovery/writer.py:93 and :865. After a venue is taken down, the nightly job stops updating the start time and the price of the events there. People see the old time. If the request is rejected, an event that had no map point of its own stays frozen for good. On main all these cases update. Smallest fix: do not count our own change as a staff edit, and put `venue_location` back when the venue opens again.
3. [major] supabase/migrations/20261223150000_pxdrill_01_takedown_followups.sql:198-220. The branch empties `events.place_id`. Older rules use that link to see that a venue is taken down, so they stop working. A database test that passes on main now fails: `pdytb_youtube_counts_test.sql`, "an event at a removed place is blocked". Ticket alerts and search let these events through as well. Smallest fix: these rules must also read `event_venue_tags.place_id`, or the link stays and only the words shown to people change.
4. [major] supabase/migrations/20261223150000_pxdrill_01_takedown_followups.sql:93 and :236-237. A purge of a source leaves that source's text behind, in `event_venue_tags.was`. The purge empties the event and deletes its history, but not this copy. The runbook promises "No row from the source is left" (docs/runbooks/takedown-drill.md:45). Only staff can read it. Smallest fix: when an event is hidden by a purge, delete the text in its tag. Add the case to the purge drill.
5. [minor, settle before landing] supabase/migrations/20261223150000_pxdrill_01_takedown_followups.sql. The pushed branch `claude/pxrep-fix1-6tljpl` uses the same number (`20261223150000_pxrep_02_report_note.sql`). Main has neither. Each number can be used once, so the second to land stops the database update or is passed over. Smallest fix: give one of them a new number at landing.
6. [minor] supabase/migrations/20261223150000_pxdrill_01_takedown_followups.sql:171-174. When the event is removed too, its tag is deleted, and the kept words with it. If the founder later brings both back, the event stays "Zeddance at the venue", "Venue not listed", with no link and no tag. On main it comes back whole. The hand-over says "Nothing was deleted"; that is not true here. Smallest fix: keep the place ID in the tag, or put the link back when the event is removed.
7. [minor] supabase/migrations/20261223150000_pxdrill_01_takedown_followups.sql:111-118. A venue whose name is a common word spoils the text. With a venue called "Social", "A social evening for social dancers" becomes "A the venue evening for the venue dancers". Other signs in the text change as well: "½" becomes "1⁄2" and "™" becomes "TM". Smallest fix: match the capital letters for a one-word name, and leave the rest of the text as it was.
8. [minor] supabase/migrations/20261223150000_pxdrill_01_takedown_followups.sql:223. The removed venue's exact map point is copied to each event that has none. It stays there, also after a rejected request, and the event keeps its spot in searches near a place. So the venue can still be found. The runbook does not say so. Smallest fix: write it in the runbook, or keep only the area.
9. [minor] apps/mobile/src/features/onboarding/phonePlans.ts:67-75. A plan the person removes while the clean-up is writing comes back. Tried with a slowed store: it was there again. The window is very short. The web version is safe. Smallest fix: read each slot again just before writing it.
10. [minor] apps/mobile/src/features/onboarding/phonePlans.ts:51 and apps/web/src/consumer/kept/pruneKept.ts:14. A kept plan loses its place for good when the place is only hidden for a while (an open request that is later rejected). By reading. Kept saves have the same known limit. Smallest fix: add it to the known limits.
11. [minor] services/discovery/src/discovery/series.py:175. Events at a removed venue all have the same venue words, "Venue not listed". Two weekly nights with the same title at two removed venues would be joined into one series. By reading. Smallest fix: skip tagged events there.
12. [minor] services/discovery/src/discovery/pii.py:39. The scan for people's contact details reads the events the job wrote, but not the copy in `event_venue_tags.was`. By reading. Smallest fix: add the column to the list.
13. [minor] apps/web, page `/plans/<id>`. The merged page is at the 300 KB limit (300.0 KB, and 299.9 KB on the newer main). It passes, and the hand-over says so. The next change there will probably fail the check. Smallest fix: none here; plan a small trim.
Verdict: not ready to land. Every major is in one part of the work, the change to events at a removed venue (part 6). The rest (warnings, fast hiding, honest note, dates, kept plans) has no blocker and no major. The quickest way: land parts 1 to 5, and hold part 6 until Nilay answers finding 1. If the name stays, findings 2, 3, 4, 6, 7, 8, 11 and 12 go away with it.

# pxdrill, first review

Reviewed: `origin/claude/pxdrill-build-3m19yd` at 112d1a15a, merged locally on `origin/main` at c12aff4cd. No conflict. Not pushed. Made-up data on throwaway local databases only. No code was changed.

**Main moved during the review**, to d826d8c9c. The branch now conflicts with it in one line of `apps/web/app/(consumer)/plans/page.tsx`. Keep both sides:

    return <RequireSignIn askAge signedOut={<><PruneKeptPlans /><NoAccountPlans /></>}><PlansList /></RequireSignIn>;

Settled this way, on the newer main: web and phone typecheck clean, the three web test files pass (63 of 63), and 62 pages are measured with none over the limit. The new commits change nothing under `supabase/migrations`, `services` or `infra/jobs`, so the database and discovery results stand. The other tests were not run again.

This work is the follow-up of the **takedown** drill (`.review/pf18-c3.md`). It is not about backups. The builder's brief is not in the repository, so its hand-over (`.handover/pxdrill.md`) was used for what was asked.

## Can the drill harm a real database?

No. The branch does not touch the two drill scripts. It adds one line to a test list (`infra/jobs/drill/test_registry.py`).

Tried, and refused before anything connected:

- `infra/jobs/takedown-drill.sh` with the database names `postgres`, `plansy_prod`, `my_staging`, `tonightly` and `drill_prod_x`.
- `scripts/takedown-drill.sh` with another host, a second host hidden in the address, a name that does not say test, and a name that says staging.

The new database test runs in one transaction and rolls back.

The **migration** does change real rows. It edits listed events at venues that are already removed or held, once, when it is deployed. This is how it went on 20,000 places, 5,000 events and 2,000 waiting questions:

- It took 6.2 seconds.
- 1,111 events at closed venues were tagged. None kept the link or the name.
- The 3,889 events at open venues were unchanged, by checksum.

There is no tested way back. The hand-over names one (`event_venue_tags.was`), but see findings 4 and 6.

## Finding 2: what was run

The real nightly writer, on a venue with one event. The source then moved the start from 20:00 to 22:00 and the price from 1,500 to 2,500.

| Case | Main | Branch |
| --- | --- | --- |
| No request | updated | updated |
| Venue held by a request | updated | **old time and price stay** |
| Request rejected, the event had its own map point | updated | updated |
| Request rejected, the event had no map point | updated | **old time and price stay** |

Why: the writer remembers a fingerprint of what it wrote. If the event differs, it takes that as a staff edit and from then on changes only the status and the last check. The new trigger changes those same fields. After a rejected request everything goes back except the map point, so the fingerprint still differs.

A cancelled event is still shown as cancelled.

## Finding 3: what was run

One event at a venue that a request then holds.

| Rule | Main | Branch |
| --- | --- | --- |
| Video counts may be read for an event at a removed place | blocked | **allowed** (the failing test) |
| A person can switch on a ticket alert | refused | **accepted** |
| The alert may be sent | no | **yes** |
| The event is found in search | no | **yes** |

- By reading, two more follow the same pattern: the home feeds, and the check before an event goes into a collection.
- The search rule on main says: "An event at a place that is not live (taken down, purged) is not shown."
- If Nilay wants these events in search, that is fine, but it should be a decision. The hand-over does not mention it.
- On main an event the nightly job made also comes back into search, because the next run drops the link. So main is not strict here either.

## Finding 4: what was run

A venue is held, then the source of its event is purged. After the purge:

- The event: no description, no organiser, hidden. History: 0 rows.
- The tag: still holds the source's description and the organiser's name.

The words did not come back to people: the event stays hidden.

## The six parts

| Part | State |
| --- | --- |
| 1. Warning when a listing joins a request later, or was hidden first | Works |
| 2. Hiding many at once | Works. 500 places: 4.2 seconds before, 0.45 after |
| 3. "a place that is hidden" | Works |
| 4. Dates with the day first are asked about | Works in the finder, the console and the database |
| 5. Kept plans lose a removed listing's name | Works. Findings 9 and 10 |
| 6. Events at a removed venue | Findings 1 to 4, 6 to 8, 11 and 12 |

Also checked and fine:

- Visitors and signed-in people cannot read the tags. Curators can read them and cannot change them.
- When the venue and the event are on one request and it is rejected, both come back whole.
- A takedown that meets the nightly job waits for it and goes through. Main can lock at the same point.

## Tests run on the merge

    database tests, all 67 files:             5493 ok, 1 not ok (pdytb_youtube_counts_test.sql, test 32)
      the same file on main:                  no failure
      pxdrill_takedown_followups_test.sql:    54 ok, 0 not ok
    takedown drill, official script:          162 passed in 4.72s
    older drill script:                       passed: 72, PASS (without the warehouse step)
    discovery on Postgres, 4 files:           97 passed, 0 failed
    api, 6 files near the change:             Test Files 6 passed (6); Tests 79 passed (79)
    console, database:                        Test Files 8 passed (8); Tests 152 passed (152)
    console, unit:                            Test Files 14 passed (14); Tests 111 passed (111)
    agents: finder, extract, router, start:   Test Files 5 passed (5); Tests 180 passed (180)
    web: pf27, pf27fix, sign-in:              Test Files 3 passed (3); Tests 63 passed (63)
    phone: onboarding and plan:               Test Files 17 passed (17); Tests 251 passed | 2 skipped (253)
    web page sizes:                           61 measured, 0 over 300.0 KB; biggest /plans/<id> at 300.0 KB
    typecheck api, console, web, phone, agents: no errors
    lint of the changed files in those five:    no errors

How they were run:

- Each group had its own copy of the database, so no group disturbed another.
- The drill image was built without the DuckDB web extension. The drill does not use it.

Not run: the other API, web, phone and discovery tests, the warehouse step, the console in a real browser, staging and a real phone.
