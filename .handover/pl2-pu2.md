# pl2-pu2: finish oracle/pu2 (row PF3)

Status: finished

Model: the one the brief named. Effort: medium (the brief's setting).

## What changed

- Merged `origin/oracle/pu2` with `origin/main` (as of `94c1f241d`). Main already had the ps2011 "by area" page,
  identical to the branch's copy, so only the per-source page and the two fixes were new. Main's later work is kept
  in every conflict.
- The migration is renamed to `20261222100000_pu2_01_source_quality.sql`, after main's latest, so staging does not
  see it out of order.
- Major 1, paused source: an event with no live source left is now set to `hidden`, as places already were, and
  shown again when a live source has it. Every "live only" read honours it. A takedown or merge still wins.
- Major 2, switched-off place: the map (`places_pins`) and its counts list only live places; the booking record,
  desk request and trust routes refuse the place for a plan that did not choose it; "ask for another place" refuses
  it; a released hold no longer keeps it (the minor left in `.review/pu2-c2.md`).
- Sources already switched off when the migration runs are now applied too (`private.pu2_backfill`).
- A source purge still hides and counts its own events (my first version broke B08's purge drill).
- Old pu2 tests that had never run, or predate main's newer rules, had their made-up data updated. No assertion was
  loosened. The trend-count test now sets low label thresholds for itself.

## Read paths

"Safe" means a paused source's event, or a switched-off place, does not show there.

| Path | State |
| --- | --- |
| Tilly: find by title, venue events, city search, event cards, last check before sending | Safe (checks sources; status hidden too) |
| Tilly: places by name and id, suggestions, plan picks, candidates | Safe (live only) |
| Explore and Today feeds, ranking search, Trending | Was open for events. Fixed (status hidden) |
| Notifications (saved place, favourite place, opening soon, new near you, night facts) | Fixed for events; places were safe |
| Ticket and table alerts | Fixed for tickets; tables were safe |
| Plan from a card or an Ask, add a pitch, repeat a plan | Safe (refused) |
| Places search and nearby | Safe (live only, kept places too) |
| Map pins and category counts | Was open to the plan's members. Fixed |
| Public events list and event page, event buzz | Safe (row-level rule and status) |
| Saves, Today's own saved and visited places, Seen feed, editorial picks, things to do | Safe (live only) |
| Booking: record, desk request, trust | Was open. Fixed; the plan that chose the place may still book it |
| Ask for another place | Was open. Fixed |
| Booking agent demo venues | Safe (made-up venues, no source) |
| Shared links: guest card, Take share targets, link-outs | Safe (live checks, or read as a signed-out visitor) |
| Admin console | Staff see hidden rows, by design |
| Place page and its buzz, ratings, photos | Open to members of the running plan that chose it, by design |
| The plan's own screens, party page, WhatsApp messages about the plan or its booking | Show the chosen place inside its plan, by design |

## Tests run

Run in a cloud session with a local database (all migrations applied).

- `pnpm --filter @tonightly/admin test`: `Test Files 10 passed (10)`, `Tests 123 passed (123)`
- `pnpm --filter @tonightly/admin test:db`: `Test Files 9 passed (9)`, `Tests 197 passed (197)`
- `apps/api` `npx vitest run`: `Test Files 121 passed (121)`, `Tests 1374 passed | 10 expected fail (1384)`
  (before the one-line `released` change; the two source-switch files after it: `Tests 10 passed (10)`)
- `supabase test db`: `Files=62, Tests=5325`, `Result: PASS`
- `apps/api` module suites: advisory 39, consents 30, editorial 6, freshness 20, seen 20, takes 130, whatsapp 51, all
  passed. Ask: `Tests 1 failed | 96 passed (97)`. The failure (`level1.test.ts`, "every free host at its limit")
  also fails on `origin/main`. Not from this branch.
- `apps/admin/scripts/b08-suite.sh`: exit 0, nothing fails only with b21. `007_site_forms_test.sql` has 4 failures
  without b21 on main too; `001_coverage_test.sql` has 1 there, expected because that run drops this branch's objects.
- `db-unapply.sh` then `db-apply.sh`: both exit 0.
- `typecheck` and `lint` in `apps/api` and `apps/admin`: clean.

Fail-then-pass proof:

- Major 1, `event-source-switch.test.ts` on main's Ask code and the earlier migration: `4 failed | 2 passed (6)`;
  with the fix: `6 passed (6)`.
- Major 2, `places-switched-off-search.test.ts` on main's places route: `1 failed (1)`; with the fix: passes.
- New paths, `source-switch-paths.test.ts` and the new case in `plans-repick-asks.test.ts`, with the new fixes taken
  out: `7 failed | 26 passed (33)`; with them: all pass.

## Done when

- Both majors have a failing-then-passing test: yes (above).
- The path list is in the hand-over: yes.
- The branch contains origin/main and merges cleanly: yes at `94c1f241d`.

## Line for STATUS.md (not edited here)

`pu2 (row PF3): admin data quality by source is ready to land. Both majors fixed with tests; migration
20261222100000 also applies to sources already switched off. Not yet deployed or seen in a browser.`

## Known limits

- The public events list can still list an event from a live source whose venue is hidden (main's behaviour for any
  hidden venue; Tilly leaves it out). The venue's name and page stay closed.
- If staff set a hidden event back to live while its source is paused, the public list and Tilly still leave it out,
  but the feeds would show it until the next switch.
- The kept-place rule for booking allows any earlier booking of the same plan at that place, ended ones included.
- Not run: the Python service tests, browser or end-to-end tests. The admin page was not opened in a browser.
- The database objects for this were not applied anywhere but the local test database.
- The assigned branch name starts with a vendor's name, and one merge commit of mine repeats it in its default
  message. Repo rules forbid that; I did not rewrite pushed history. Land it under another name, for example as a
  squash, and delete this branch.

## What is left

- Land the branch (orchestrator).
- On staging, apply the migration and check the count of places and events it hides for sources already off.

## Founder said

Nothing typed in this session.
