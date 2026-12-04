Round: 1
Findings: 7
Blockers: 0
Majors: 0

Scope: `git diff 3e2236e0...e3acdc4b` (oracle/plmon2 against main): the fix of minor findings F1 to F9 in the restore drill, health check, test.sh, README and restore runbook. Builder hand-over: `.handover/plmon2-fix1.md`.

Was round 1 earned (decision 144 (6)): yes. The hand-over has a self-check against the brief, one line per finding F1 to F9, each naming the test that proves it; the test count lines (before 39, after 51) and the dry-run lines are pasted; `bash -n` ran on the three scripts. There is no other lint for these shell files in the repo. Part 3 of test.sh (Supabase image, needs Docker) is named as not run.

1. [minor] infra/monitoring/healthcheck.sh:271 The red drill line says "read the last line of infra/staging/backups/drill-log.tsv". Since this fix a FAIL stays red when NOTRUN lines come after it (test "a FAIL then a NOTRUN shows FAIL"), so the last line is then a NOTRUN, not the failed drill. The person on call reads the wrong line. Suggested fix: have `src_drill_age_cmd` return the time of the FAIL line and print it ("the drill at <time> FAILED: `grep FAIL ... | tail -1`"), or say "the last FAIL line".
2. [minor] infra/monitoring/healthcheck.sh:134 A dump is called "unreadable" (FAIL) only when pg_restore's error line contains "input file". That is the cut-off case. Other damage gives other lines (for example `could not uncompress data`, `possibly corrupt archive`, or the same messages in another language), and those fall into "unchecked": SKIP with the text "pg_restore did not run, or the dump is still being written". So a damaged newest backup shows SKIP with a wrong reason, and at most a WARN after 6 scheduled runs, never red. Before this change any non-zero pg_restore exit was FAIL, so this case got weaker. Checked by hand on Postgres 16 (a 12 MB custom dump): cut to 85 % gives `could not read from input file: end of file` (FAIL, right); 32 bytes changed at the middle gives `could not uncompress data: incorrect data check`, and 8 bytes changed at a third gives `could not uncompress data: invalid block type`; both exit 1 and both land in SKIP. Suggested fix: decide "could not run" from positive signs (no `pg_restore:` line at all, exit 126/127, a docker error), and treat any `pg_restore: error:` line as unreadable. Add a test with a dump that has bytes changed in the middle, not cut.
3. [low] infra/monitoring/healthcheck.sh:68 (and :138, README.md:35 and :101, monitoring.env.example:48) `BACKUP_FRESH_MINUTES` says a newer dump "may still be being written". Neither writer leaves a half-written `*.dump`: deploy.sh writes `<name>.dump.partial` and renames it, and nightly-backup.sh writes `.partial-<pid>.dump` (a dot file the `*.dump` glob does not match), reads it in full and only then renames it. So the rule only holds back a real FAIL for up to 10 minutes. Harmless, but the reason given is not true. Suggested fix: say why it exists (a guard for a hand-copied dump), or drop it.
4. [low] docs/runbooks/restore.md:19 "First two minutes" still says `tail -3 drill-log.tsv` shows "time, PASS or FAIL, seconds". It can also show NOTRUN, and after a few NOTRUN lines `tail -3` no longer shows the FAIL that made the drill line red (see 1). Suggested fix: mention NOTRUN and add `grep -v NOTRUN infra/staging/backups/drill-log.tsv | tail -3`.
5. [minor] docs/runbooks/restore.md:62-69 Case 4 restores a dump up to a day old over live staging while `auth.users` is left as it is. With `--clean`, pg_restore drops and re-adds the `public.users -> auth.users` foreign key. If an account was deleted since the dump, that key cannot be re-added, pg_restore prints an error, and staging runs on without the key. The runbook only says "if it prints errors, read them" and does not say which lines are expected (deploy.sh says "a few cannot drop lines are normal") or what to do about this one. test.sh cannot catch it: its `auth.users` still holds the id. Suggested fix: name the expected lines and add the one step for the key case (find the `public.users` ids missing from `auth.users`, decide, then re-add the key), still marked as not walked on staging.
6. [low] infra/monitoring/test.sh:219 The comment says the test runs "Case 3's pg_restore line on a nightly file"; the runbook now has that line as Case 4, which is what the test proves (restore.md:69 cites test.sh for it). Suggested fix: say Case 4.
7. [low] docs/runbooks/restore.md:28-29 The decision table now has two rows that can both be true: "the newest deploy.sh backup holds the damage and an older one is clean" (Case 2) and "a nightly backup is newer than the last deploy.sh backup and from before the damage" (Case 4). It does not say which to choose. Suggested fix: one line, "if both are true, take the newer clean file: it loses less".

Checked and found right:
- F1: `--from-latest` now prints a table with rows only in staging as a LOST note and passes; the fresh drill still fails on any row-count difference (the `MISMATCH` branch is unchanged), so a lost table in a fresh drill still fails. The 85 % cut still fails on the pg_restore error alone.
- F3: the drill line's awk gives FAIL > NOTRUN-after-PASS > PASS age as written; I traced the seven logged orders in test.sh by hand and they match.
- F4: an unchecked or unreadable result is never written to the `backup-verified` cache (only on exit 0).
- F5: the pg_dump wrapper makes the write between snapshot and dump certain; the test also checks the row was written.
- F8: the foreign-key read failing goes through `die_norun`, and the EXIT trap drops the scratch database.
- No secrets, personal data or hard-coded home paths in the diff; no workflow file touched; no AI or vendor name in the changed files.

Test runs (this session, cloud, Postgres 16 binaries, no Docker):
- `timeout 900 bash infra/monitoring/test.sh`: "Result: 51 passed, 0 failed" (parts 1 and 2 ran; part 3 printed only its header note: the real Supabase image needs Docker, so it was not run).
- Hand check for finding 2: a throwaway Postgres 16 on a unix socket, one custom dump, then `pg_restore -f /dev/null` on the good, cut and changed copies (results above). Not a repo test.
- No package typecheck: the diff changes no workspace package (only shell scripts and Markdown), so `pnpm install` and `pnpm --filter <package> typecheck` had nothing to check and were not run.
- A test for finding 2 (a dump damaged in the middle, not cut) is missing.

Tests: pass
Verdict: minors only
