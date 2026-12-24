# pwfix-map

Status: finished
Run as: the model and effort set in the brief (effort medium). Model names are kept out of the repository.

Base: origin/main (d08d1609e0), which already contains origin/oracle/stack-1224a.
The stack head was 91a1692cc6, one commit past the 9f6e3dfc7f named in the brief.

## What changed

M3, the map opened when nothing is open (web):
- With only Right Now on and nothing open, `/map` now shows the map, "Nothing we know is open right now"
  and "See all places".
- "Clear all", turning Right Now off and "Clear filters" no longer lead back to the bare `/map`
  (which turns Right Now on again). They go to `/map?all=1`, which shows every place.
- With other chips on, the empty state is as before, and its "Clear all" now works.
- Files: `apps/web/app/(consumer)/map/page.tsx`, `search/SearchView.tsx`.

M4, no event on the map (web and phone):
- Cause: the database answer for an event held no `lat` or `lng`.
- New migration `supabase/migrations/20261224030000_pwfix_01_event_spot.sql` adds them to
  `ranking.event_display` (the venue place's spot, else the event's own). Search and the feeds use it.
- On the web map an event is now drawn as an event pin, offset so it does not cover its venue's dot.
- The reason under the map ("no exact spot yet") now shows only for events that really have no spot.

Phone: M3 is not there (the phone has no map that opens with Right Now on, and its "Clear all" resets
the search). M4 is fixed by the migration: the phone already reads `lat` and `lng`. No phone code changed.

## Tests

Each new test failed before its fix.
- `packages/ranking/test/db/event-spot.test.ts` (new): `Tests  1 passed (1)`
- web `app/(consumer)/search` (4 new): `Tests  31 passed (31)`
- web `src/consumer/test/screen-claims.test.ts`: `Tests  5 passed (5)`
- api `places-switched-off-search` and `collections-feed`: `Tests  6 passed (6)`
- ranking SQL tests: `total 299 checks, 2 failed, 1 files with problems`. Same totals without the new
  migration, so not caused by this change.
- Type checks: web and ranking clean. Lint clean on the changed web folders and the new test.
- Web first-screen check after a build: `First screens: 63 measured, 0 over 300.0 KB`

The full suite was not run.

## Done when

- M3 fixed on web, with a test that failed first: yes.
- M3 on the phone: not present.
- M4 fixed on web and phone, with a test that failed first: yes (database test; web pin test).
- Tests of changed files and neighbours, type checks, web first-screen check: yes, as above.
- Hand-over written: this file.

## Known limits

- Not looked at in a browser or on a phone. The map tiles and pins were checked as data only.
- The other ranking database tests could not run here: loading the shared fixtures stops on
  `menu_items_menu_id_fkey`, before any test. Worth a separate look.
- The new database test connects directly for that reason and makes its own events.
- `/map?all=1` shows the first 48 places (walk minor m4, not in this task).
- On the phone, an event pin can sit over its venue's pin (the phone map was not changed).

## Left to do

- Merge, then apply the new migration where the database runs.
