# pl2-pu2-onefix: one last fix for pu2 (switching off a place source)

Status: finished

Model: the one the brief named (opus). Effort: the brief asked for medium; this session could not read its own effort setting.

Started from `origin/claude/product-tonightly-review-fixes-4yfwxr` (`774e1709`) with `origin/main` (`6db54825`) merged in.
Main had not moved when the work ended.

## Founder said

Nothing typed in this session.

## What changed

**The major.** After a purge, a plan that had chosen the place read it at the middle of the city, and the plan page's
Directions button used that point. Now the plan's members do not get the place until a running source gives it a map point.
This is one line in `private.plan_kept_place`: `and not private.pu2_spot_lost(p)`. A place that is only switched off, not
purged, is still kept for its plan at its real point.

**The test.** One new test in `apps/admin/test/db/sourcequality.test.ts`, run in two orders (page paused first, vendor
paused first). It reads as the plan's member: after the purge nothing, with the page back on still nothing, and with a real map point the
place at that point. Before the fix both failed with `expected [ Array(1) ] to have a length of +0 but got 1`.

**The merge with main.**

- `private.admin_report_decide` is now main's newest version (idecide-phone, with the lines that take a guest's words out)
  plus this branch's one pu2 line. A line-by-line comparison shows that pu2 line as the only difference.
- The database step is now `supabase/migrations/20261224020500_pu2_01_source_quality.sql`. Main's newest is `20261224020200`.
- `apps/api/src/modules/ask/stream.ts`: both rules kept. An event must have a running source, and be still on and not started.
- `db-apply.sh` and the admin test harness: idecide-phone's step runs, then pu2's, last.

No place source was switched off or purged on any database, except made-up ones inside local test databases.

## Tests run

Local databases in this session, made-up data.

- The new test before the fix: `Tests  2 failed | 82 skipped (84)`. The whole file after: `Tests  84 passed (84)`
- Admin database tests: `Test Files  9 passed (9)`, `Tests  240 passed (240)`
- Admin unit tests: `Test Files  17 passed (17)`, `Tests  159 passed (159)`
- API Ask tests: `Test Files  16 passed (16)`, `Tests  124 passed (124)`
- API contract (`source-switch-paths`, `places-switched-off-search`, `plans-repick-asks`, `bookings-self`, `bookings-self-checkin`,
  `places-credits-merge`, `takedown-everywhere`, `venue-listing`, `listings`, `plans-i-decide-words`):
  `Test Files  10 passed (10)`, `Tests  165 passed (165)`
- API takes, `moderation` only (it decides reports): `Tests  50 passed (50)`
- Discovery `tests/test_writer.py` on a real database: `25 passed`
- `idecide_phone_redaction_test.sql`: `Files=1, Tests=39`, `Result: PASS`
- Database tests next to the change, 15 files (001, 002, 005, 010, b27, idecide, pf18, pfgdel, ps209, ps212, ps2013, pxdrill):
  `Files=15, Tests=2689`, `Result: PASS`
- All 144 database steps build from zero.
- Type checks and lint of `apps/admin` and `apps/api`: `7 successful, 7 total`

Not run, by the rule of 22 Dec: the rest of the API, discovery and database tests, `services/vendor-import`, `b08-suite.sh`,
and browser tests. The member's read was tested through the database's own read rule, not through the API's `getPlace`.

## Done when

The brief has no "done when" list. Its lines:

| Line | Result |
| --- | --- |
| Start from the named branch with main merged in | Done |
| Fix only the one major, with its new test | Done |
| `admin_report_decide` keeps both sets of lines | Done |
| `idecide_phone_redaction_test.sql` passes 39 of 39 | Done |
| Database step is 20261224020500 | Done |
| No place source switched off or purged | Done; made-up ones in local tests only |
| Tests of changed packages, database tests, type checks | Done for the diff and its neighbours; see "Not run" |

## Known limits

- A place that was purged once and has since come back is not kept for its plan if the source of its new map point is then
  switched off. Members then see it as no longer listed. Worked out by the last check, not run.
- The limits in `.handover/pl2-pu2-last.md` still stand, except its minor about "Listing removed", which this fix closes.

## Left

- The one check that follows this fix.
- The two minors of the last check, not touched: a purged listings page's map point can be shown again; and
  `db-unapply.sh` lacks the lost-spot check (it stops with an error today, so it cannot do harm).

## For the orchestrator

- Land it as one new commit. The branch's older history has merge messages and author names that the repository's rules do
  not allow. The branch name does not follow the rules either.
- If `20261223160000_pxrep_01_reports.sql` is run once more, as `STATUS.md` asks, run `20261224020200` and then this step
  again after it. Otherwise the older report decision comes back, without the redaction lines and the pu2 line.
- `STATUS.md` is not changed; it has no line for pu2 yet.
