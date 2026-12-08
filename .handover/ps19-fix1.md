Status: finished
Model and effort I ran as: sonnet, medium
What I did: Rewrote the OSM undo in docs/ops/STAGING.md as a direct restore of the named step D file (stop api and worker, pg_restore, start them again).
Steps A, D, E now read the URL from .env.staging and carry a real guard; step D is one chain so a failed or stale backup stops the load; the Overture dry run names release 2026-11-18.0.
Added services/ingest/tests/test_staging_runbook.py (text checks plus a stub-docker trial of the blocks).
Files changed: docs/ops/STAGING.md, services/ingest/tests/test_staging_runbook.py, .handover/ps19-fix1.md
Wiring files touched: none
Tests run and result:
- `python3 -m pytest -rs tests/test_staging_runbook.py tests/test_run_sh.py` (from services/ingest): pass, `23 passed in 2.30s` (15 runbook + 8 run.sh)
- `ruff check .`: pass, `All checks passed!`
Findings:
- 1 (major): undo is now a direct `pg_restore ... < "$BK"` of `tonightly_staging-before-osm.dump`, with `compose stop api worker` before and `up -d --no-build api worker` after (env file named, same as step 7). Restore error does not stop the restart. Text says it loses everything done after the backup, "cannot drop" lines are normal, api and worker restart even on errors, and tables created after the backup are not dropped. No `deploy.sh rollback` in the text. "Roll back" table untouched. Test: test_undo_restores_the_named_file_not_deploy_rollback, test_stub_undo_*.
- 2 (minor): A reads `DATABASE_URL` from `.env.staging` by sourcing it in a subshell (as deploy.sh does, so quotes work); no typing, no percent-encoding advice. `staging_guard()` drops a `?query` suffix and checks the name is `tonightly_staging`; used in A, D and E. Host `supabase_db_tonightly` is the stack's container name, which run.sh reaches on its network (the example env file shows only an empty `DATABASE_URL=`, so the host in the real file is not checked by me). Test: test_guard_is_real_and_no_password_is_typed, test_stub_guard_*.
- 3 (minor): step D is one `&&` chain: guard, refuse if the final file exists, `rm -f` only the `.partial`, dump, mv, non-empty check, then the load. A second run of D after a load refuses and leaves the good backup. Text says the file is rotated out after 7 later dumps (copy it elsewhere). Test: test_backup_gates_the_load, test_stub_backup_then_load, test_stub_failed_dump_stops_the_load, test_stub_old_backup_is_kept_and_load_is_refused.
- 4 (minor): dry run uses `overture --area nairobi --release 2026-11-18.0 --dry-run` (flag exists in `__main__.py`); text also says to move a later-release parquet out of services/ingest/data first. Test: test_overture_dry_run_names_the_release.
- 5, 6: left (not mine).
Restore tried: YES, on a throwaway local PostgreSQL 16 (not Docker, since no Docker daemon here): created a database named tonightly_staging with the six schemas, took the same `pg_dump -Fc -n ...` backup, changed rows and added a table, then ran the same `pg_restore --clean --if-exists --no-owner -n ...` command. Result: exit 0, rows back to the backup, `private` data back; a table created after the backup stayed (now written in the runbook). The throwaway server was stopped and deleted. NOT tried: the docker exec and compose stop/up wrapping against the real stack (stub docker only: order stop < restore < up checked). Commands for a person to try on a copy: run the undo block against a scratch `tonightly_staging_copy` after `createdb -T`.
Self-check against the brief:
- Undo restores the named file, stops and starts api and worker, no deploy.sh rollback: test_undo_restores_the_named_file_not_deploy_rollback.
- Guards in A, D, E that can fail, no password typed: test_guard_is_real_and_no_password_is_typed and test_stub_guard_blocks_when_not_staging.
- Failed or stale backup stops the load: test_backup_gates_the_load plus the three stub-docker trials above (failed dump, existing file, ok path).
- Overture dry run names the release: test_overture_dry_run_names_the_release.
- Hand-over says restore tried on a throwaway database and staging not touched: this file.
- Status finished, pushed: this file.
Known limits: Staging, the real compose project and the real .env.staging were NOT touched or opened. The `.env.staging` DATABASE_URL host was not checked (names only). The 7-dump rotation is stated from deploy.sh, not run. Test file skips when docs/ops/STAGING.md is not mounted.
What is left or risky: Findings 5 and 6. A person should read the undo once on a copy before relying on it.

## Founder said
nothing
