# Review plmn09, round 1

Reviewed: `git diff origin/main...origin/oracle/plmn09` (base b93662a, tip 939d8cc): `infra/monitoring/healthcheck.sh`,
`infra/monitoring/test.sh`, `.handover/plmn09-fix1.md`. Hand-over: `.handover/plmn09-fix1.md`.

Round 1 was earned: the fix brief has a "Done when"; the builder ran `infra/monitoring/test.sh` and gave the result
(53 passed, 0 failed, part 3 not run); self-check and known limits are in the hand-over. Only the three listed files changed.

Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] infra/monitoring/healthcheck.sh:153 The FAIL time never reaches the drill line. The awk now prints `failed <time>`, but `read -r kind ts` splits it and the `else` branch echoes only `$kind`, so `src_drill_age_cmd` still returns plain `failed`. The comment on line 145 and the hand-over ("the restore drill <time of the latest FAIL line> FAILED") are wrong. Checked: a log of PASS, FAIL (2026-12-01), NOTRUN prints `FAIL  drill  the restore drill FAILED: run grep FAIL ...` with no time. The new test only checks for `grep FAIL` and `tail -1`, so it misses this. Suggested fix: in the `else` branch echo `${kind:-none}${ts:+ $ts}`, and in test.sh assert that the date of the FAIL line appears in the output. The main point of finding 8 (do not send people to the last line, which may be a NOTRUN) is fixed.
2. [minor] infra/monitoring/healthcheck.sh:134 Now any `pg_restore: ` line on a non-zero exit gives FAIL with the reason "it may be cut off". That also covers a pg_restore that runs but fails for a reason that is not a damaged file, for example `pg_restore: error: unsupported version (1.16) in file header` (the container's pg_restore is older than the pg_dump that wrote the file, as after an image rollback) or `out of memory`. A good backup then shows red with the wrong reason. This is rare: deploy.sh and nightly-backup.sh both dump with the same container, and both write to a temporary name and rename. Checked and fine: a pg_restore that could not start (docker exec refused, `false`, command not found) or was killed without output stays SKIP; the "just written" guard still runs after this test and still gives SKIP for a dump under BACKUP_FRESH_MINUTES. Suggested fix: send `unsupported version` to "unchecked", or put the first pg_restore line in the FAIL detail so the reason shown is the real one.
3. [low] infra/monitoring/healthcheck.sh:171 The rule text ("FAIL if pg_restore says the archive is not readable (cut off)") and the FAIL detail on line 262 ("it may be cut off") still describe the old, narrower rule. Suggested fix: say "damaged or cut off" and show pg_restore's first line.
4. [low] .handover/plmn09-fix1.md:7 "Eight were already fixed there": seven were (1-6 and 10); 7 was accepted, not fixed. The known limit ("a translated pg_restore line without the `pg_restore: ` prefix") is almost moot, because pg_restore keeps its program-name prefix in every language; only the word "error:" is translated. Suggested fix: correct the count; drop or reword the limit.
Tests: pass
Verdict: minors only

## The ten fix findings: stated answer for each

| # | Finding | Builder said | Reviewer checked |
|---|---|---|---|
| 1 | alert.sh: log route counts as delivered | already fixed on main | True. alert.sh:102: when a paging route is named in ALERT_ROUTES, only `paged=1` gives exit 0. Test "ntfy failed, log written: exit 1" and "log-only delivery does not count" pass. |
| 2 | ntfy topic and HEARTBEAT_PING_URL in `ps` | already fixed on main | True. alert.sh:88 and healthcheck.sh:157 pass the URL as a curl config on stdin (`curl -K -`). Test "ntfy topic is on curl's stdin" passes. |
| 3 | SMTP login not escaped | already fixed on main | True. alert.sh:39 `cfg_escape` escapes `\` and `"`; used for user and password on line 61. Test with `pa"ss\w` passes. |
| 4 | row counts miss `ranking` and `pseudo` | already fixed on main | True. backup-drill.sh:33 sources schemas.sh (`public private pseudo ranking wh_export staging_ops`); counts use it (line 81). Test "ranking and pseudo schemas are counted (5 tables)" passes. |
| 5 | cleanup trap set too late | already fixed on main | True. backup-drill.sh:154 `trap cleanup EXIT` comes before the snapshot and pg_dump (line 190). Test "a failed pg_dump leaves no file" passes. |
| 6 | `--from-latest` FAILS a good backup | already fixed on main | True. backup-drill.sh:262-274: LOST tables are a note under `--from-latest`. Test "table missing in the restore PASSES and names the table" passes. |
| 7 | outside foreign keys read from live staging | accepted known limit | Agreed: the finding itself says Accept; it can only give a false FAIL, never a false PASS. |
| 8 | red drill line says "read the last line" | fixed | Fixed in the main point: the line now says `grep FAIL ... \| tail -1`. Finding 1 above: the promised FAIL time is not shown. New test fails when the fix is reverted (checked). |
| 9 | only "input file" errors count as unreadable | fixed | Fixed. Any `pg_restore:` line on a non-zero exit is FAIL; no-output failures stay SKIP; the just-written guard still applies. Finding 2 above for the over-wide edge. New test fails when the fix is reverted (checked). |
| 10 | `--fixture` with `--alert` sends real alerts | already fixed on main | True. healthcheck.sh:36 exits 2; also the SKIP counter (line 279) and the heartbeat (line 327) skip fixture runs. Test "--fixture with --alert is refused (exit 2)" passes. |

## Tests

`timeout 900 bash infra/monitoring/test.sh` on the branch tip: `Result: 53 passed, 0 failed`.
Part 1 (no database) and part 2 (throwaway Postgres from local binaries, unix socket, no TCP port) both ran here.
NOT RUN: part 3, the real Supabase image (no Docker or container in this session). A batched server DB gate follows.

Mutation check: in a scratch copy, the two changed lines of healthcheck.sh were put back to their `main` form. Exactly the two
new tests failed ("drill FAIL line text", "damaged dump"); the other 50 passed. So both new tests guard their fix.

Nothing was sent: the checks ran with shimmed curl/docker or against 127.0.0.1 on a closed port, `MONITORING_ENV_FILE=/nonexistent`,
no `--alert`, and no live or staging system.

## Other checks
- `set -e`: `read -r kind ts <<<"$r"` always returns 0 here; `${dr%% *}` handles both `failed` and `failed <time>`, so a fixture
  file holding plain `failed` still gives FAIL. FAIL then NOTRUN still shows FAIL (test passes).
- Repo rules: no secrets, no personal data, no hard-coded user paths, no vendor name in the diff or the fix commit message.
  Only the three listed files changed.
