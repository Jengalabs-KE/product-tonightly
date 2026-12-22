# pf18-fix2: takedown drill, fix round 2

Status: finished

Model: opus. Effort: medium.

Base: `claude/pf18-fix1-source-switch-ihstkm` with `origin/main` (37f86d5) merged. The round 2 check is copied to `.review/pf18-c1.md`.

## For the orchestrator first

- **Migration `20261222180000` was edited in place.** It is not on main. The number is unique. Main has `20261222190000` already, so a database that has that one must accept this one out of order, as the round 2 check says.
- **One name was added to the approved list in `supabase/tests/001_coverage_test.sql`:** `take_listed`. App roles may call it. It answers only yes or no for one ID, like `place_is_live`. The read rule needs it.
- **Registry note, still true:** if `private.source_switched_off_places` reaches main, add it to `infra/jobs/drill/test_registry.py`. It is not there today.

## How each major was closed

1. **The curator sees the note.** `parseEvidence` keeps `notes`. The queue item shows them in a red box, "Before you decide:", above the facts and the Approve button. Every note the writer sends is shown, not only the takedown one. Unit tests cover the reading and the page.
2. **A find that already waits is closed when its listing is removed.** Two steps, for a place and an event:
   - At the removal: a waiting find with the same name (a place within 150 m or with no map point, an event within 90 minutes) has its question closed as rejected and its candidate deleted. Nobody can publish it before the next run. The find itself is kept, so if it is something else it is only asked about again.
   - At the next run: the writer matches it in full. A clear match is emptied, and its questions and candidate go (`discovery_forget_twin`). An unsure one is asked again with the warning. If a curator already has the question, the warning is added and the facts stay as they are.
3. **The database's own read rules check the listing.** `takes_read` and `private.take_visible` now ask `private.take_listed`. Takes, photos, comments, reactions and venue replies about a hidden or removed place or event are read only by the author and by moderators and the founder. A person who commented still reads their own comment. New database test: `pf18_takes_of_removed_listings_test.sql`. It fails on the old rules (8 of its 13 checks).
4. **The drill's own image has its package.** `trafilatura==2.4.0` is in `services/ingest/requirements-dev.txt`. The official script ran in the image: 161 passed.

## Minors

- 5 closed: sure only within 50 m with the full names equal, ignoring case, accents and punctuation. The rest goes to a curator.
- 6 closed: places hidden by staff are read too. If one may be the match, a curator is asked and nothing is wiped.
- 7 not fixed, a known limit: the fix is not small. A link has no tie to the removed item once its sources are deleted, and the next read brings it back.
- 9 closed: a merged record counts as listed while the record it was merged into is live, in the API and in the database.
- 10 half closed: the phone no longer shows "About the venue" when the venue cannot be read. The missing venue name waits for the tag.
- 8 and 11: written as known limits, below and in `docs/runbooks/takedown-drill.md`.

## Tests run

Made-up data, on a throwaway local database (Postgres 17, the project's own image).

    database tests (all files):          Files=64, Tests=5349, Result: PASS
    drill, official script and image:    161 passed in 5.94s
    discovery with Postgres, 2 parts:    739 passed / 920 passed, 1 skipped (counted from the progress dots)
    console, unit:                       Test Files 11 passed (11); Tests 98 passed (98)
    api, files that touch Takes:         Test Files 48 passed (48); Tests 677 passed | 1 expected fail (678)
    api, takedown-everywhere, with the
      new test for merged records:       Test Files 1 passed (1); Tests 2 passed (2)
    phone, tests that open the event:    Test Files 5 passed (5); Tests 134 passed (134)
    typecheck api, console, phone:       clean

- Lint of the changed console, API and phone files: clean. The discovery files show 18 style warnings, all there before this branch.
- The drill image was built from the repository's Dockerfile with this machine's certificate added and with no download proxy for pip. Those two changes are not in the repository.
- Not run: the full API, web and phone suites, the warehouse step, the console in a browser, the console's database tests, staging, a real phone.

## Done when

- Four majors fixed, each with a test: done.
- Minors 5, 6, 9: done. 10: half done. 7: left as a known limit.
- Minors 8 and 11 as known limits: done.
- The tag for events at removed venues: not built, as asked.
- Migration number unique: yes.
- Database, discovery, drill, console, API tests and typecheck: run, all pass.

## Known limits

- **8.** A new event at a removed venue goes to a curator only when the venue's name is spelled nearly the same. "Zebra Terrace Lounge, Westlands Rd" is published at once and shows that name. The founder allows the name on events.
- **11.** The one-time pass is slow with many removals: 40 removed listings and 8,000 pages took 4 seconds, 3,000 removed ran over 2 minutes. Count the removed listings before the deploy (the query is in the runbook).
- **7.** The list of event links kept for a listing page can spell a removed event's title. Staff only.
- A waiting find that spells the name in another way keeps its question, without a warning, until the next discovery run.
- A waiting find with the same name keeps its own copy in the discovery store until the next run. Staff only.
- Finds near a removed place now go to a curator more often. How many is not measured.
- The new warning box has not been seen in a browser.
- With no signal, the phone also hides "About the venue", because it could not read the venue.

## What is left

1. A check of this branch (deletion and privacy, high risk).
2. The tag "venue not on Plansy", as its own row. Then remove the curator step for new events there.
3. Still open for Nilay from fix 1: how long a held save may stay on a phone, and `venue_changes.evidence`.

## Line for STATUS.md

PF18 takedown drill: fix round 2 done, all four majors closed and the official drill passes in its own image. Next: a check. Open for Nilay: held saves, `venue_changes.evidence`. The venue tag is a later row.
