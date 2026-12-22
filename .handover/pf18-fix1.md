# pf18-fix1: takedown drill, fix round 1

Status: finished

Model: opus. Effort: medium.

Base: `claude/deletion-propagation-stores-75dr03` with `origin/main` merged. The review is copied to `.review/pf18-r1.md`.

## For Nilay and the orchestrator first

**The brief and the newest review differ on finding 3.** The brief asks for new events at a removed venue to go to a curator. The review file was changed after its first version: it records Nilay's words "Keep it on events" and "but it can have atag or somrething to inform", and reads them as "new ones may still be listed, with a tag".

I followed the brief:

- Events already listed keep the venue's name. Nothing is blanked. This fits both.
- A new event found at a removed venue waits for a curator, who can publish it.
- **The tag is not built.** It was not in this brief. It needs its own row (API field, web, phone).

If Nilay wants new events there listed without a person, remove the `_at_held_venue` check in `writer.py` (`_publish_event`), and build the tag first.

**Whoever lands second must edit the registry.** `infra/jobs/drill/test_registry.py` fails once the source-switch migration (table `private.source_switched_off_places`) and this branch are both on main. Add that table to `REGISTRY`. It is not on main today.

## How each major was closed

1. **Only a clear match is wiped** (`writer.py`). Clear means the matcher says "same", or the same event ticket link and a start within 90 minutes, or a venue within 150 m whose name is 0.8 alike or more. Everything else goes to a curator with the note "may be a removed listing: check before publishing". Nothing is wiped when an open listing (live or hidden by staff) may be the match, even if a removed one matches better. A find a person has approved is not asked about again. The review's four cases are tests, with and without a database.
2. **A removed venue found with no map point** goes to a curator with the same note. It is not wiped and not published.
3. **New events at a removed venue** go to a curator with the note "the venue may be a removed listing". Existing events are untouched. In the console, a takedown request that names a venue now lists its upcoming events, so staff can tick them before Remove.
4. **Other people's Takes** of a removed or held place or event are gone from `GET /takes/:id` and `GET /users/:id/takes`. The same rule now covers a Take's comments, reactions and the friends feed. The author keeps theirs. Both routes are in `takedown-everywhere.test.ts`, signed out and signed in as someone else. The run sheet is corrected.
5. **Older removals and the page cache.** The clean-up is now one function, used by the trigger and by a one-time pass at the end of the migration (`private.pf18_clear_removed`, safe to run again). Migration `20261222180000` was edited in place. Discovery leaves a taken-down item out of a page before it saves it, also when the page did not change, and drops the raw feed text. The drill reads the feed again and tests the one-time pass.

While testing 5, I found one more leftover: deleting an event's series wrote an old version of the removed event, with its title. It is now deleted too.

## Minors

- 6 closed: all writing SQL files stop unless the database name says staging, test or drill, and stop on any error. They use the IDs that `seed.sql` prints, not names.
- 7 closed: new last step, `cleanup.sql`, removes Drill Cafe.
- 8 closed: only the scheme and host ignore upper and lower case.
- 9 closed: the query is ignored when the link ends in an image type.
- 10 half closed: web and phone now drop a save only on our API's own `not_found`. **Left:** a save is still lost when a listing is only on hold. Keeping it hidden for some days would keep a removed name on the phone past 24 hours, so that is a choice for Nilay.

## Tests run

All on a local database with made-up data.

    database tests:            files: 63 failed files: 0 ok lines: 5336 not ok: 0
    infra/jobs/drill:          161 passed
    discovery (3 parts):       1018 passed, 1 skipped / 607 passed / 18 passed
    api (8 files on Takes):    Test Files 8 passed (8); Tests 84 passed (84)
    api, Takes module:         Test Files 10 passed (10); Tests 130 passed (130)
    web, account.test.ts:      Test Files 1 passed (1); Tests 11 passed (11)
    phone, onboarding:         Test Files 4 passed (4); Tests 76 passed (76)
    console, unit:             Test Files 9 passed (9); Tests 93 passed (93)
    infra/jobs/test.sh:        103 passed, 0 failed

- Typecheck of api, web, phone and console: clean. Lint of the changed folders: clean.
- The new API test fails when the old `views.ts` is put back.
- Upgrade: a place and an event were removed on main's schema, then the migration was applied. The menu, session, series and submission text went. The open venue kept its menu.
- Staging SQL, on throwaway databases: refused on a wrong name, without the IDs, and on a second run. The full run, check and clean-up worked.
- Not run, as asked: the full API, web and phone suites. The merge session runs them.

## Done when

- Five majors fixed, each with tests: done.
- The review's four cases as tests: done.
- Both Takes routes in `takedown-everywhere.test.ts`, run sheet corrected: done.
- Migration edited in place, older removals cleaned, page cache does not refill: done.
- Minors 6 and 7: done. 8 and 9: done. 10: half done, see above.
- Registry note: above.
- Database, drill, discovery, and the API, web and phone tests of the changed files: run, all pass.

## Known limits

- The drill ran from a local Python environment, not in the importer image. The warehouse step was not run.
- Nobody has looked at the console's new list of upcoming events in a browser. It typechecks and the unit tests pass. It shows only events linked to the venue by ID, 50 at most.
- An event that carries only a map point at a removed venue, with no venue name, is still published. It shows no name.
- A page read by a model may be read again after its text changes, and that staff-only reading can name a removed event again.
- The one-time pass finds older cached pages by title. A page that spells the title in another way stays until it is next read.
- A site that serves different pictures from one path ending in an image type, by query only, loses all of them when one is taken down.
- More unsure finds now reach the curators' queue. How many is not measured.

## What is left

1. A second review of this branch (deletion and privacy, high risk).
2. Nilay: finding 3 (curator or list with a tag), and how long a held save may stay on a phone. `venue_changes.evidence` is still open from pf18.
3. Build the "venue not listed" tag as its own row.
4. Walk `docs/runbooks/takedown-drill-staging.md` on staging.

## Line for STATUS.md

PF18 takedown drill: fix round 1 done, all five majors closed. Next: second review. Open for Nilay: new events at a removed venue, the tag, held saves, `venue_changes.evidence`.
