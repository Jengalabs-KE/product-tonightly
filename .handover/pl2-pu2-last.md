# pl2-pu2-last: last fix for pu2 (switching off a place source)

Status: finished

Model: the one the brief named (opus). Effort: medium.

Started from the fix round 3 branch. Merged main at `90af6932a`. The last check is copied to `.review/pl2-pu2-c2.md`.
It names one major. That is fixed. Its minor is left.

## What changed

**The major: after a purge, a place could go live at the middle of the city.** A purge replaces the map point with the
middle of the city. A place in that state now stays hidden until a running source gives it a map point.

- New helper `private.pu2_spot_lost`. True when a purge emptied the place, or it stands on the purge's stand-in point,
  and no running source gives a location.
- It is checked in all three places the review names: `pu2_show_again`, `b27_show_again` and `pu2_place_name_changed`.
- It also covers a case the review did not list: the purged source gave only the map point, not the name. Same fault,
  same wrong pin. A test showed it.
- A map point that arrives later now shows the place, as a new name already did. Without this the place would stay hidden
  for good. A map point alone never shows a place that no running source names.

**The merge with main needed three changes.**

- The database step is now `supabase/migrations/20261224010000_pu2_01_source_quality.sql` (was `20261222170000`).
  Main's newest is `20261224000100`. Unlanded branches hold `20261224000200`, `20261224000500` and `20261224005000`.
- Main now has its own `admin_report_decide`, which refuses a report that changed after staff opened it. The old copy in
  this step would have brought back the form without that check. The step now carries main's version plus its one pu2 line.
- Text conflicts in the admin README, `db-apply.sh`, the admin test harness, `test_writer.py` and `001_coverage_test.sql`:
  both sides kept. pu2 is applied last in the harness and in `db-apply.sh`.

No place source was switched off or purged on any database, except made-up ones inside local test databases.

## Tests run

Local databases in this session, made-up data.

- New tests against the step before the fix: `Tests  7 failed | 75 passed (82)`. After: `Tests  82 passed (82)`.
  The seven: three orders of pausing and purging, own scraper, map point only, vendor market off and on, name only.
  An eighth new test (map point but no name) passed before too; it guards the new trigger. The old test that expected
  the wrong result now gives its page source a map point.
- Admin database tests: `Test Files  9 passed (9)`, `Tests  236 passed (236)`
- Admin unit tests: `Test Files  17 passed (17)`, `Tests  155 passed (155)`
- API contract (`source-switch-paths`, `places-switched-off-search`, `plans-repick-asks`, `bookings-self`,
  `bookings-self-checkin`, `places-credits-merge`, `takedown-everywhere`, `venue-listing`):
  `Test Files  8 passed (8)`, `Tests  107 passed (107)`
- Discovery `tests/test_writer.py` on a real database: `25 passed`
- `services/vendor-import` with its database: `84 passed`
- `supabase test db`, 11 files next to the change (001, 002, 005, 010, b27, pf18, pxdrill, ps209, ps212, ps2013 takedown):
  `Files=11, Tests=2533`, `Result: PASS`
- `apps/admin/scripts/b08-suite.sh`: exit 0. See the first known limit.
- `apps/admin`: typecheck clean; lint clean on `test/db` and `src/lib`.

Not run, as the brief asks for the diff only: the full API, discovery and database suites, the API Ask tests, browser tests.

## Done when

The brief has no "done when" list. Its points, line by line:

- Start from the named branch and merge current main: yes.
- Last check copied in: yes.
- Only the majors, each with a test that failed first: yes, one major.
- Minors listed as left: yes, below.
- Database step numbered after main's newest: yes.
- Discovery and API tests of the change: yes, passed.

## Known limits

- `apps/admin/scripts/db-unapply.sh` stops with an error and changes nothing. Main's pf18 step added triggers on a
  function that script drops. The same drop also fails inside `b08-suite.sh`, so its "without" run is not fully without
  the console's functions. Found here, not fixed: it is not from this branch.
- A purged place that only a source with no map point names stays hidden until a running source gives a map point.
- Staff can still set a purged place live by hand. Not changed.

## Left

- Minor (review finding 2): members of a decided plan see their purged place as "Listing removed" at the middle of the
  city. With this fix that lasts until a running source gives a map point. Suggested fix, not tried: leave out places in
  `vendor_scrubbed_places` in `plan_kept_place`.
- Seen by the review, not counted: a place under a takedown while its source comes back stays hidden when the takedown is
  then rejected, until the next switch-on.
- The known limits of `.handover/pl2-pu2-fix3.md` still stand.

## For the orchestrator

- **Order matters.** `STATUS.md` says to run `20261223160000_pxrep_01_reports.sql` once more after the new API is up. Do
  that before this step. If it is run after, run this step again: otherwise a report decided "hide" is forgotten when the
  source comes back. This step is safe to run again.
- `STATUS.md` is not changed here; it has no line for pu2 yet.
- The branch name given to this session does not follow the repository's naming rule. Rename it when landing, and use your
  own commit subject.
