Round: 3
Findings: 3
Blockers: 0
Majors: 1

Reviewed: the pl2-pu2-fix2 branch at `118057f8` against `origin/main` at `8b1ecd66`, on a local merge that was not pushed. The branch
already contains main, so the merged files are the branch's files, with no conflict. Independent check; report only, nothing
fixed. "Migration" means `supabase/migrations/20261222170000_pu2_01_source_quality.sql`. Every trigger below was run on a local
database with made-up data unless it says "read only".

## The two points from round 2

- **Major (a purged place became public again): closed for ordinary sources, not for our own scrapers and vendors.**
  - Closed: purge of a running source, purge of an already paused source, and a paused source's name value deleted. The place stays
    hidden when another source is switched on, and members of a decided plan no longer read it. A purge of an own scraper or a
    vendor source is also safe.
  - Still open: the third case (name value deleted while paused) for an own scraper or a vendor. See finding 1.
- **Minor (rollback script): closed.** Run on saved made-up rows: two places and an event hidden by a pause came back. A place hidden
  by hand first and a purged place stayed hidden. No pu2 function, trigger, table or index was left. `db-apply.sh` then ran
  through and hid the same three again; they came back when the source was switched on.

## Migration number

- **No two files share a number on the merged tree.** Main ends at `20261222160000` (pfgaps); this one is `20261222170000` and runs last.
- For later landings: an unlanded branch holds `20261222160000_pf20_01_place_verified_at.sql`, which clashes with main, not with this one.
  Another unlanded branch holds `20261222180000_pf18_01_takedown_drill.sql`, which is free.

## Findings

1. [major] Migration:321 (`b27_show_again` on every switch-on), with Migration:390-393 (only one of the two lists is cleared).
   **A place taken down from a paused own scraper becomes public again when any other source is switched on.**
   - How to trigger: an own scraper is the only source of a place. Pause it. Take down that one place
     (`private.own_item_takedown`, which the own-import takedown command calls). The place is hidden and its values are gone. Switch OpenStreetMap off and
     on. The place is `live` with its old name, and a signed-out visitor reads it (1 row).
   - The same happens when a paused vendor's values for one place are deleted.
   - Why: places of own scrapers and vendors are kept in the older list, `vendor_switched_off_places`. The new clean-up clears only
     `source_switched_off_places`. With no values left, B27's rule no longer says "hide".
   - On main, switching OpenStreetMap on leaves the place hidden. Only another vendor or own source brings it back there. This
     branch makes every source do it, so it is wider than before.
   - Not affected: a takedown while the scraper is running, a full purge, and a Google Maps public-page takedown.
   - Smallest fix: redefine `private.b27_show_again()` in this migration with one more condition: a source that is neither paused
     nor opted out gives the place a name value. Tried on a scratch copy: the place stayed hidden, for an own scraper and for a vendor; `sourcequality` 70 passed; the purge,
     B27, ps202, ps209 and ps2013 database tests had no failure. Add a test for an own scraper and for a vendor.
   - Clearing the second list in the trigger is not the better fix. A place hidden because a market is off could then be forgotten
     while its source is running (read only).

2. [minor] Migration:390-393 with `private.place_open_to_plan` (Migration:662). **A purged place can now be booked by a plan that never
   chose it.** New in this fix.
   - How to trigger: pause the only source of a place, then purge it. A plan that never chose the place records its own booking
     there. The API accepts it (201) and stores it; the venue reply record also answers (200). With the source only paused, both
     give 404. Before this fix the database rule refused the purged place too.
   - Why: the rule refuses only places in the switched-off list, and the purge now takes the place off that list. The note at the
     end of the migration still promises the refusal.
   - Minor because the caller needs the place's ID, and the API code on main accepts any hidden place here (read only).
   - Smallest fix: in `place_open_to_plan`, also refuse a hidden place that has no name value, unless the plan chose it. Or correct
     the note and list it as a known limit.

3. [minor] `supabase/migrations/20261212800003_ps209_04_own_switches.sql:283`. **A place stays hidden although a running source names it.**
   - How to trigger: an ordinary source S and a vendor V both name a place. Pause S, pause V, purge V, switch S on. The place has its
     name back but stays hidden. Staff can set it live.
   - Main gives the same result, so the fix did not cause it. It is the class of case the branch promises to handle.
   - Smallest fix: when the purge takes the place off the vendor list and another paused source still names it, add it to
     `source_switched_off_places`. Or list it as a known limit.

Seen, same on main, not counted: a purged place has no name value, so the new guard does not stop a later step that sets it live. Tested
with a direct status change on both. A rejected takedown or an undone merge ends in the same change (read only).

## Near the fix, tried and held

- Two sources name a place, both paused, one purged: hidden, and shown when the other comes back.
- One paused, the running one purged: hidden, counted by the purge, and shown when the other comes back.
- One source gives the name and another only a phone number: after a purge of the first, switching the second does not show the place.
- Loaders that delete and rewrite values cannot lose a place this way while its source is paused: a paused source's writes are refused,
  so the whole load rolls back (read only).

Tests: pass

- `apps/admin` database (`sourcequality`, `quality`, `rights`): `Test Files  3 passed (3)`, `Tests  128 passed (128)`
- `apps/admin` all database tests: `Test Files  9 passed (9)`, `Tests  218 passed (218)`
- `apps/api` contract (`source-switch-paths`, `places-switched-off-search`, `plans-repick-asks`): `Test Files  3 passed (3)`,
  `Tests  38 passed (38)`
- `apps/api` Ask (`event-source-switch`): `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- `supabase test db`, every file: `Files=63, Tests=5344`, `Result: PASS`
- `apps/admin/scripts/b08-suite.sh`: exit 0, no check fails only with the branch.
- No test covers findings 1 to 3. That is why the suites pass.

Not run: the full API suite, discovery's Python tests, lint, typecheck, browser tests. The hand-over reports the first four as passing.

Verdict: fix needed (one major)
