Status: finished
Model and effort I ran as: fable, medium

What I did:
- The drill now restores in three parts: tables and rows, then the account ids (id only) go into the scratch `auth.users`, then indexes and foreign keys. A staging database with accounts passes, fresh and with `--from-latest`.
- Failing cases came first (commit "failing cases first"): red on `users_id_fkey`, green after the fix.
- Part 2 and part 3 test databases both hold one made-up account now. The error rule and the allow-list are unchanged.

Files changed:
- infra/monitoring/backup-drill.sh
- infra/monitoring/test.sh
- infra/monitoring/README.md (one sentence)
- docs/runbooks/restore.md (one paragraph: how the drill handles accounts, what `STOP: could not fill` means)
- .handover/plmon-fixz.md

Wiring files touched: none

## How the fix works
- `backup-drill.sh` reads from staging's catalogue (read only) every foreign key that goes from a backed-up schema (`schemas.sh`) to a table outside them.
- After `pg_restore --section=pre-data --section=data`, for each such key it runs, as `supabase_admin` with triggers off:
  `insert into auth.users (id) select distinct id from public.users where id is not null on conflict do nothing`.
  The ids come from the restored `public.users`, so it is right for an older backup too. Only key columns are named. Nothing is read from staging's `auth.users`: no phone, no email.
- Then `pg_restore --section=post-data`. Error lines of both runs are judged together by the same rule: anything outside the allow-list fails the drill. The foreign key error is NOT on the allow-list (still the same 2 patterns).
- If a fill fails (a key into a table the scratch database does not have) the drill is a FAIL that names the key. It never skips a key.
- New value `DRILL_SCRATCH_PREP=schemas` (copy the managed schemas only, no extensions): test.sh part 2 uses it on plain Postgres. Default stays `supabase`.
- Low from the check, fixed on lines I changed: the managed-schema copy now runs with `ON_ERROR_STOP` and prints its first error lines. Checked on the Supabase image: the copy is clean.

## Foreign keys from the app schemas into auth, storage or realtime
One only: `public.users.id -> auth.users(id)` (`users_id_fkey`, `supabase/migrations/20261129000000_schema_v0.sql:104`).
Checked two ways: a search of `supabase/migrations/` for `references auth|storage|realtime`, and `pg_constraint` in the local Supabase database (all 6 app schemas against every other schema): 1 row. None into `storage` or `realtime`. The drill handles any future one the same way without a code change.

## Tests run and result
All through the heavy gate.

1. Before the fix (red), `bash infra/monitoring/test.sh` with local Postgres 16 binaries:
```
  FAIL  drill: fresh drill with one account (exit 1)
      pg_restore: error: could not execute query: ERROR:  insert or update on table "users" violates foreign key constraint "users_id_fkey"
STOP: pg_restore failed: pg_restore: error: could not execute query: ERROR:  insert or update on table "users" violates foreign key constraint "users_id_fkey"
Drill FAIL in 0s (restore step: 0s).
  FAIL  drill --from-latest good backup with one account (exit 1)
      pg_restore: error: could not execute query: ERROR:  insert or update on table "users" violates foreign key constraint "users_id_fkey"
Result: 34 passed, 5 failed
```
2. After the fix, the same command (part 2 RAN, part 3 not needed): pass.
```
Part 2: throwaway Postgres
  ok    nightly backup: 4 runs keep 3 in backups/nightly/, the deploy.sh dump is untouched
  ok    nightly backup: nothing written to the folder deploy.sh reads
  ok    drill: fresh drill with no account PASSES while a writer inserts into staging (same snapshot)
  ok    drill: the ranking and pseudo schemas are counted too (5 tables)
  ok    drill: drill dump deleted and scratch database dropped
  ok    drill: a failed pg_dump leaves no file in backups/drill
  ok    drill: fresh drill with one account PASSES (users_id_fkey restored)
  ok    drill: only the account id is copied into the scratch auth.users
  ok    drill --from-latest: a good nightly backup with one account PASSES
  ok    drill --from-latest: a backup cut to 85% FAILS
  ok    healthcheck: the same cut-off backup shows FAIL on the backup line
  ok    drill --from-latest: a table with rows in staging that is missing in the restore FAILS
  ok    drill: a pg_restore error outside the allow-list FAILS
  ok    drill: a foreign key into a table missing from the scratch database FAILS
  ok    drill: staging database not reachable is logged NOTRUN (a warning, not a red week)
  ok    healthcheck: the drill line is WARN after a NOTRUN
Result: 39 passed, 0 failed
```
3. Part 3, `bash infra/monitoring/test.sh` without local binaries, on jenga-cloud against the real Supabase image (17.12) with its own throwaway database: pass. This session ran on the server, so part 3 RAN here.
```
Part 3: the real Supabase image (when the container is running): throwaway database built like staging
  ok    Supabase image: the throwaway database has one account (auth.users and public.users)
  ok    drill on the Supabase image: a fresh drill with one account and the DEFAULT allow-list PASSES
  ok    drill on the Supabase image: the account id is filled into the scratch auth.users
  ok    drill on the Supabase image: app-schema tables counted and restored identically
  ok    nightly backup on the Supabase image: app-schema dump written and readable
  ok    drill --from-latest on the Supabase image: the nightly (app-schema) dump with one account PASSES
  ok    drill on the Supabase image: scratch database dropped
Result: 30 passed, 0 failed
```
4. Dry runs: `backup-drill.sh` lists 9 steps and ends "Dry run finished: 9 steps listed, nothing touched." Step 6 now reads:
```
[6] Restore the dump into tonightly_staging_drill in three parts (the timed step: this is how long a real restore takes)
    $ docker exec -i supabase_db_tonightly pg_restore -U postgres --no-owner --section=pre-data --section=data -d tonightly_staging_drill < <dump>   # tables and rows
    $ docker exec -i supabase_db_tonightly psql -U supabase_admin -d tonightly_staging_drill -c "insert into auth.users (id) select distinct id from public.users on conflict do nothing"   # the same for every foreign key into a schema that is not in the dump: key columns only
    $ docker exec -i supabase_db_tonightly pg_restore -U postgres --no-owner --section=post-data -d tonightly_staging_drill < <dump>   # indexes, constraints, foreign keys
    (dry run: not run)
```
   `healthcheck.sh --dry-run` ends "Dry run finished: 12 checks listed, nothing changed."

## Self-check against the brief
- Fresh drill with one account PASSES; before the fix it FAILED on `users_id_fkey`: yes, red and green above.
- `--from-latest` on a nightly dump with one account PASSES: yes, part 2 and part 3.
- Zero accounts still PASSES: yes ("fresh drill with no account PASSES").
- Cut-off dump, missing table, pg_restore error outside the allow-list still FAIL: yes. The third had no case of its own; added ("a pg_restore error outside the allow-list FAILS").
- The part 3 database has an account: yes, `test.sh:210-213`:
  `ACC3=00000000-0000-4000-8000-000000000003`
  `add_account3() { docker exec -i "$CT" psql ... -d "$TDB" -c "select private.create_auth_anchor('$ACC3')" -c "insert into public.users (id) values ('$ACC3')" ...; }`
  and the test "the throwaway database has one account (auth.users and public.users)".
- No file outside the list changed: yes. `git diff --stat origin/oracle/plmon` shows only the five files above.
- Hand-over says finished and how far behind: on 3 Dec at writing time `oracle/plmon` was 53 commits behind `origin/main` and 24 ahead (I see the same after a fetch: 53 behind, 24 ahead). plmon is not yet on main. Committed, not pushed (this visible session commits only; the orchestrator reads the folder).

## Known limits
- The server has no Postgres binaries and I installed nothing. For part 2 I copied the Postgres 16.16 binaries out of the `postgres:16` image already on the server into a scratch folder and pointed `PGBIN`, `PATH` and `LD_LIBRARY_PATH` at them. No PostGIS in them; part 2 does not need it. The targeted check can do the same or use its own binaries.
- Part 3 ran before my last three small edits (a quieter `drop schema` in part 2, one README sentence, one runbook paragraph). Part 2 ran again after them: 39 passed.
- The list of outside foreign keys is read from live staging. With `--from-latest`, a key that is in an old backup but no longer in staging gets no fill and the drill FAILS loudly (it does not pass wrongly).
- The fill assumes the outside table accepts a row with only its key columns. True for `auth.users` on the Supabase image (checked). If a future target does not, the drill FAILS with `could not fill`.
- Test fixtures hold made-up ids only (`00000000-0000-4000-8000-00000000000x`) and one `example.invalid` address that the test proves is not copied.

What is left or risky: nothing for this part. Lows fixed on lines I changed: `test.sh` also tries `origin/oracle/p2stage`; the result line now names what was skipped instead of always "part 2 skipped". Minors #4-#10 from round 2 untouched, as told.

## Founder said
nothing
