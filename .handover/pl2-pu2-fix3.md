# pl2-pu2-fix3: third fix for pu2 (switching off a place source)

Status: finished

Model: the one the brief named. Effort: medium.

Started from the fix round 2 branch and merged main at `76cfb9e5c`. The round 3 check is copied to `.review/pl2-pu2-c1.md`.
The last merge of main (two commits, phone components and guest web pages) touches no database, API or admin code, so
the tests were not repeated after it.

## What changed

All database changes are in `supabase/migrations/20261222170000_pu2_01_source_quality.sql`. It has not landed, so it
is edited in place.

1. Major, closed. `private.b27_show_again()` is redefined with one more condition: a source that is neither paused nor
   opted out gives the place a name value. The list is not cleared in the trigger. Tests: an own scraper's place taken
   down while the scraper is paused, and a paused vendor's values deleted. Each switches another source off and on and
   checks that the place stays hidden and a member cannot read it.
2. Minor 2, closed. `private.place_open_to_plan` also refuses a hidden place with no name value, unless the plan chose it
   (winning pitch or booking). Test: a purged place, one plan that chose it and one that did not.
3. Minor 3, closed (a few lines). A new trigger, `a_pu2_purge_remembers`, runs before B27's purge trigger. A hidden place
   on the purged source's list that another paused source still names is put on the switch's own list, so it comes back
   with that source. Test: page source and vendor paused, vendor purged, page source back.

`apps/admin/scripts/db-unapply.sh` and `b08-suite.sh` remove the new trigger and function and put
`b27_show_again` back as B27 wrote it. Checked on the local database: unapply removes all three changes, apply
brings them back.

## Tests run

Local database in the session.

- The four new tests against the old migration: `Tests  4 failed | 70 passed (74)`
- Admin all database tests: `Test Files  9 passed (9)`, `Tests  222 passed (222)`
- Admin unit tests: `Test Files  10 passed (10)`, `Tests  123 passed (123)`
- API contract `source-switch-paths places-switched-off-search plans-repick-asks`: `Test Files  3 passed (3)`,
  `Tests  38 passed (38)`
- API Ask `event-source-switch` (with `src/modules/ask/vitest.config.ts`): `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- API `vitest run`: `Test Files  1 failed | 123 passed (124)`, `Tests  1 failed | 1391 passed | 10 expected fail (1402)`.
  The failure is `test/cost-map.test.ts`: it runs `services/agents/test/cost-map.test.ts`, where one case passed the
  5 second limit on this machine. That file alone with a longer limit: `Tests  54 passed (54)`. The branch changes
  nothing in `services/agents` or `scripts`.
- `supabase test db`: `Files=63, Tests=5344`, `Result: PASS`
- `apps/admin/scripts/b08-suite.sh`: exit 0, no check fails only with the branch.
- `lint` and `typecheck` in `apps/admin` and `apps/api`: clean.

Not run: discovery's Python tests (no discovery code changed in this round), browser tests.

## Done when

- A place taken down from a paused own scraper stays hidden when another source is switched on: yes, tested.
- The same for a paused vendor's deleted values: yes, tested.
- A purged place cannot be booked by a plan that never chose it: yes, tested at the database rule.
- A place a running source names is not left hidden after a vendor purge: yes, tested.
- Admin database, API contract, Ask, `supabase test db` and `b08-suite.sh` run: yes.

## Known limits (not fixed)

- A hidden place with no name value at all, whatever hid it, is now closed to a plan that did not choose it.
- A purged or emptied place has no name value, so nothing in the database stops staff or a rejected takedown setting it
  live (same on main).
- A vendor purge can still leave a place hidden when its other name is from a source whose market is switched off
  (read only, not tested).
- A place whose only running source is in a switched-off market stays live.
- A guest with the link sees "No longer listed" for the winning place of a decided plan, while members see its name. For
  Nilay to decide.
- A paused source's duplicate event merged into an event with no source row hides the kept event.

## For the orchestrator

- The branch this session was assigned does not follow the `cloud/tonightly-<task>` naming rule in the repository's
  rules. Nothing was pushed anywhere else. Rename it when landing.
- `scripts/db-start.sh` fails on a machine with no local network yet, with this Docker version. Creating the network
  first by hand got past it. Not changed: outside this task.
- Some merge commit subjects on this branch (two from this round, more from earlier rounds) carry branch names that
  break the naming rule. They are pushed and history is not rewritten here. Use your own commit subject when landing.
