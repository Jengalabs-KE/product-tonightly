# pl2-pu2-fix1: fix round 1 for pu2 (row PF3)

Status: finished

Model: the one the brief named. Effort: medium (the brief's setting).

Review copied to `.review/pl2-pu2-r1.md`.

## What changed

The migration is now `20261222160000_pu2_01_source_quality.sql`: main gained `20261222150000` during this
run, so it was re-dated. It is changed in place and is not applied anywhere but local test databases.

1. A decision to hide stands. New `private.pu2_decided` makes the switches forget a listing. A report decision,
   the staff listing action and discovery's own hides call it. Staff can now record a hide on a listing only the
   switch hid. The staff action answers the status the listing really has.
2. No listing goes live while its sources are all off: a guard on `listing_status` of places and of events, and a
   check after a place loses a name value. The purge's own put-back passes the guard.
3. Switches run one after the other (one lock, taken before any row).
4. The review's second option: only the winning pitch and live bookings keep a switched-off place, for reading and
   for booking. Before there is a winner, members see it is no longer listed. Nilay may prefer the other option.
5. A switch coming back on shows places of every source type, from both hidden lists. A new name from a running
   source shows the place again.

Minor 11 (the header) is fixed. `apps/admin/README.md` and both unapply scripts are updated.

Old tests that relied on an active pitch keeping a place now make that pitch win first. One test of that exact
rule ("only an active pitch before a winner") is replaced by the opposite one.

## Tests run

Local database in the session, all 128 migrations applied. Main was merged twice more afterwards (web and shared-package changes, no
migration); `apps/api` typecheck, lint and the full vitest run were repeated on the final tree with the same counts.

- `apps/admin` `pnpm test:db`: `Test Files 9 passed (9)`, `Tests 215 passed (215)`
- `apps/admin` `pnpm test`: `Test Files 10 passed (10)`, `Tests 123 passed (123)`
- `apps/api` `pnpm exec vitest run`: `Test Files 122 passed (122)`, `Tests 1381 passed | 10 expected fail (1391)`
- `apps/api` module suites: advisory `39 passed`, consents `30 passed`, editorial `6 passed`, freshness
  `20 passed`, seen `20 passed`, takes `130 passed`, whatsapp `51 passed`
- `apps/api` Ask: `Tests 1 failed | 96 passed (97)`. The failure (`level1.test.ts`, "every free host at its
  limit") also happens with main's Ask files.
- `supabase test db`: `Files=63, Tests=5343`, `Result: PASS`
- `services/discovery` `pytest` with the database tests, on a fresh database: `1630 passed, 1 skipped`. On a
  database other suites had written to, one older test (`console_shape`) fails on their leftover rows.
- `typecheck` and `lint` in `apps/api` and `apps/admin`: clean. `ruff` on the three changed discovery files gives
  the same 23 findings as main.
- Before the last merge: `b08-suite.sh` exit 0; `db-unapply.sh` then `db-apply.sh` ran through.

Fail-then-pass proof (new tests, run before the fix, then after):

- `apps/admin/test/db/sourcequality.test.ts`: `19 failed | 48 passed (67)`, then `67 passed (67)`.
- `apps/api/test/contract/source-switch-paths.test.ts` (two switches at once, and the pitch list while voting):
  `3 failed | 9 passed (12)`, then all pass.
- `services/discovery/tests/test_writer.py` (discovery's own hide during a pause): failed, then passes.

## Done when

- Major 1 has a failing-then-passing test: yes (admin database tests and the writer test).
- Major 2: yes (admin database tests).
- Major 3: yes (two real connections, in the contract test).
- Major 4: yes (admin database test and contract test).
- Major 5, all four cases: yes (admin database tests).
- The branch contains origin/main and merges cleanly: yes at `71d9a0ed` (documents only since the last test run).

## Known limits

Minors left open, for STATUS.md:

- 6: a rejected or corrected takedown on a switched-off listing stays hidden with its source on until the next
  switch-on (places) or switch or source-row change (events).
- 7: pause, merge the hidden listing away, resume, undo: the split listing stays hidden. Staff can set it live.
- 8: a plan that chose an event loses its name and time while the event's source is paused. Places have a "kept"
  rule, events have none. Question for Nilay.
- 9: the directions link-out gives 404 for a place a plan kept.
- 10: web pages, share pictures and the sitemap lag a switch by 5 minutes up to a day; the admin page does not say so.

Also:

- A takedown reject counts a listing as "shown again" in its audit line even when the guard kept it hidden.
- A source purge holds the switch lock until it commits, so other switches wait for it.
- The guard works on status changes. A brand new place inserted as live by a switched-off source is not covered
  (B27 covers vendor places).
- Not run: browser or end-to-end tests. The admin page was not opened in a browser.
- The assigned branch name breaks the repo's branch naming rule, and one early merge commit message repeats it.
  Pushed history was not rewritten. Land under another name, for example as a squash.

## What is left

- Land the branch (orchestrator).
- On staging, apply the migration and count the places and events it hides for sources already off.

## Founder said

Nothing typed in this session.
