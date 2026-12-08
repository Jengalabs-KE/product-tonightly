# pdbgate3-tests hand-over

Status: finished
Model: claude-sonnet-5-5, effort high
Session: pdbgate3-tests-a1, branch oracle/pdbgate3-tests-a1

## Summary

Full table, migration report and notes: `.handover/pdbgate3-results.md`.

- main 7cc048bb: 52 migrations; pgTAP 2873/0; API 380 passed, 1 failed; admin db 99/0; notify db 72/0.
  The one failure (`wiring.test.ts`, "Events tonight") is a time-of-day fault in the test: it fails from 04:00 to
  05:00 Nairobi, which is when this ran.
- pltrend fb3d5a0c: every named test passed.
- plmon 5718ddaa: passed, with the drill's failure checks untested (monitoring script 30/0; 13 of part 2's 16
  tests ran nowhere).
- Migrations: no duplicate numbers. `20261205160000_pltrend_01` sorts before main's newest (20261206121200).
- No product code or tests changed. Nothing pushed. All own databases dropped.

## Not run

- Monitoring script part 2 (no Postgres server binaries on the server). 13 of its 16 tests ran nowhere; part 3 is
  not a stand-in. The 13 are listed under "Notes on plmon" in `pdbgate3-results.md`.
- apps/admin `test/collections` database tests and other suites the gate did not name (list in the results file).

## Where this differs from the brief

- `.review/pdbgate3-results.md` was not created: the kit refuses `.review/` files on a build part.
- The ranking trending test ran on `tonightly_b25_pdbgate3`, because it refuses names outside `tonightly_b25*`.
- The monitoring script made and dropped its own `tonightly_plmonmon<pid>` databases (name fixed in the script).
- Step 0 ran on this part's branch, whose only difference from 7cc048bb was this hand-over file.
- One `pnpm exec` call ran a `pnpm install` outside the `heavy` gate. No tracked file changed.

## Founder said
(nothing)
