# pt3a-p1: a backup that restores

Status: started

Model: Sonnet 5.6, effort high.

## Founder said

- 2026-12-23 07:13 EAT (typed in this window and signed as the orchestrator, recorded here to be safe): "Orchestrator, order 39: please start no new tests, builds or other heavy commands until I write 'go on' (about 25 minutes). Let a running one finish. Reading, writing and committing may go on; do not end your session for this and do not report untested work as finished."
  - What I changed: no test or build started after it. The work waits for "go on" before the runs listed under "Still to run".
- 2026-12-23 07:27 EAT (same window): "Orchestrator: the full run is over. Go on with your tests."
- 2026-12-23 08:04 EAT (same window): "Orchestrator: if this part has a database migration, number it 20261223230000 (git mv, update every mention); main is now at 20261223200000 and older numbers clash. This number is reserved for you. No migration: ignore this."
  - What I changed: the migration is now `20261223230000_pt3a_01_deletion_list.sql`.

## Still to run (waiting for "go on")

1. `bash infra/monitoring/test-backup.sh` again: three small fixes were made after its last pass (restore's header line, removal of a half-made checksum file, a catch-all Realtime partition in a restored database).
2. `bash infra/monitoring/test.sh` again, for the same Realtime line (the drill uses it).
3. `apps/api/test/contract/privacy.test.ts` and `apps/api/test/worker/worker.test.ts` with `TEST_DB_NAME=tonightly_pt3a_api` (not run yet: the packages are now built), then drop that database.
