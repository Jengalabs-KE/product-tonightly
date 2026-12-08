# ps19 review, round 1: hand-over

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/ps19-rev1-a1-6tgjcx, based on origin/oracle/ps19 (955c657)

Report: `.review/ps19-r1.md`. Verdict: **fix needed** (0 blockers, 1 major, 3 minors, 2 lows). Tests: pass.

## What the fixer must do

1. Major: replace the undo line in `docs/ops/STAGING.md` (line 203). `deploy.sh rollback --restore-db --apply` swaps app
   images first and stops if there is no `:previous` image, then restores the NEWEST dump, not the step D file. Give a
   direct `pg_restore` of `infra/staging/backups/tonightly_staging-before-osm.dump` (api and worker stopped), tried once
   on a throwaway copy.
2. Minors in the same runbook: a real `tonightly_staging` guard (and read the URL from `.env.staging` instead of typing
   and re-encoding the password); make a failed or stale backup visible before the load; pin `--release 2026-11-18.0`
   on the Overture dry run.

## Build "Done when", all six

1. `run.sh osm`: true. 2. `run.sh hours`: true. 3. `run.sh overture` (and `--pytest`, `--lint`): true.
4. `run-nairobi.sh` through `run.sh` with `--dry-run`/`--refresh` to both: true.
5. STAGING.md exact commands, no secret: no secret, true; commands carry findings 1 to 4.
6. Hand-over says staging not run and gives the commands: true.

## Notes

- Round 1 was earned (decision 144 (6)): a test per "Done when", pasted test and lint output, self-check, known limits.
- The builder's `test_hours.py` failure (`places.day_parts` missing on the shared database) is not from this diff: the
  column comes from migrations already on main; the diff touches no migration or ingest module.
- `DECISIONS.md` has no row 46 (it ends at 44); new OSM places were checked against the data plan instead.
- Nothing was run against staging or any database. No GitHub Actions.

## Founder said

(nothing)
