Round: 4
Findings: 2
Blockers: 0
Majors: 1

Reviewed: the pl2-pu2-fix3 branch at `71776cd49` against `origin/main` at `76cfb9e5c`, on a local merge that was not pushed. No conflict.
Independent check; report only, nothing fixed. "Migration" means `supabase/migrations/20261222170000_pu2_01_source_quality.sql`.
Every case below was run on a local database with made-up data, on this branch, on main and with the round 3 migration, unless it says "read only".

## The three points from round 3

- **Major (a taken-down place became public again): closed.** Own scraper's place taken down while the scraper is paused, or while its
  market is off, and a paused vendor's values deleted. After each, these were switched off and on: OpenStreetMap, the vendor, another own scraper, an
  own market, the vendor market, the vendor market row, the global vendor switch. For the own scraper cases, the scraper itself too.
  The place stayed hidden every time. On main it comes back.
- **Minor (a purged place bookable by a plan that never chose it): closed** at the database rule. The plan that chose it still passes. Live, candidate,
  merged-away and staff-hidden places with a name value pass as before.
- **Minor (a place left hidden though a running source names it): closed for places with a map point, but the fix opens finding 1.**

## Migration number

- **No two files share a number on the merged tree.** Main still ends at `20261222160000`; this one is `20261222170000` and runs last.
- Unlanded branches hold `20261222180000` (pf18) and `20261222200000` with `20261222200100` (pf20). No clash. An older pf20 branch still
  holds `20261222160000`, which clashes with main, not with this one.

## Findings

1. [major] Migration:329 (`pu2_purge_remembers`) with Migration:211-221 (`pu2_show_again`).
   **After a vendor purge, a place goes live at the wrong spot on the map: the centre of the city.**
   - How to trigger: a vendor gives a place its name and map point. A listings page also names it, with no map point. Pause the page. Purge
     the vendor (paused or running). Switch the page on. The place is `live`, and a signed-in member gets a pin for it on the map.
   - Seen: the real spot is -1.28, 36.8. The pin is at -1.305, 36.875, the middle of Nairobi's box. Every place in this state gets that same
     point. With no city box, the code uses 0, 0 (read only).
   - Same result when the purged source is one of our own scrapers.
   - It is a real case. The console's "add to a place we have" stores a name without a map point (this is how it was run). The discovery
     writer does the same when it matches by name (`services/discovery/src/discovery/writer.py`, `_publish_place`; read only).
   - Why: the purge replaces the map point with the city centre and hides the place, because no source gives a point any more. The fix then
     puts the place on the switch's list, and the list checks only for a name.
   - On main the place stays hidden. In round 3 it stayed hidden when the page was paused first or the vendor was still running. It already went live when the
     vendor was paused before the page; round 3 did not report that.
   - The new test "a vendor purge does not strand a place another paused source names" (`apps/admin/test/db/sourcequality.test.ts:696`)
     gives the page source a name only, so it expects this wrong result.
   - Smallest fix: in `pu2_show_again` and in `b27_show_again`, do not show a place listed in `vendor_scrubbed_places` unless a running
     source gives it a `location` value. Tried on a scratch copy: the place stays hidden in all three orders.
     `sourcequality` then gives 73 passed, 1 failed; the one failure is the test above, which needs a location value for the page.
     Main has a narrow form of the same fault (vendor market off, vendor purged, market on); the `b27_show_again` half closes that too.
   - Also needed: the same condition in `pu2_place_name_changed` (Migration:430). A running source that adds only a name to such a place
     puts it live at the city centre too. Seen on the branch; the fix for this line was not tried.

2. [minor] Migration:612 (`plan_kept_place`) with Migration:329. **Members of a decided plan see their place as "Listing removed", at the city centre.**
   - How to trigger: as in finding 1, with a plan that chose the place. After the purge and before the page is back, a member reads
     the place row: name "Listing removed", map point at the city centre. In round 3, with the page paused first, they read no row,
     which the app shows as no longer listed. What the app shows for the new row was not checked.
   - No vendor data is shown: the purge has replaced it.
   - Smallest fix: in `plan_kept_place`, leave out places listed in `vendor_scrubbed_places`. Not tried.

## Near the fix, tried and held

- B27 market hiding: a vendor place and an own-scraper place through market off and on, global off and on, and paused with the market off.
  Same results as main at every step.
- Two vendors name a place, both paused, one purged: hidden while the other's market is off, shown when it is on.
- A place staff hid, before or after the purge, stays hidden when the page is back. A place under an open takedown stays hidden too.
- A purged place whose other source gives a map point comes back with that source's own name and point.
- Rollback script, on saved made-up rows: no pu2 function, trigger, table or index left, and `b27_show_again` is main's version again with
  its rights unchanged. The place whose vendor values were deleted stayed hidden through unapply, apply and switching both sources on.

Seen, not counted: a place under a takedown while its source comes back stays hidden when the takedown is then rejected, until the next switch-on. This
fix did not touch that path.

Tests: pass

- `apps/admin` all database tests: `Test Files  9 passed (9)`, `Tests  222 passed (222)`
- `apps/api` contract (`source-switch-paths`, `places-switched-off-search`, `plans-repick-asks`, `bookings-self`,
  `bookings-self-checkin`, `places-credits-merge`): `Test Files  6 passed (6)`, `Tests  85 passed (85)`
- `apps/api` Ask (`event-source-switch`): `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- `supabase test db`, every file: `Files=63, Tests=5344`, `Result: PASS`
- `apps/admin/scripts/b08-suite.sh`: exit 0, no check fails only with the branch.
- `services/vendor-import` with its database: `84 passed`
- `services/own-import`: `41 passed, 3 skipped`. The three skipped are its database tests; they need a founder account in the test database.
- The suites pass because no test covers finding 2, and the one test near finding 1 expects the wrong result.

Not run: the full API suite, discovery's Python tests, lint, typecheck, browser tests.

Verdict: fix needed (one major)
