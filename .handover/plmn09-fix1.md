# plmn09-fix1 hand-over

Status: finished
Model: sonnet, effort: medium

## What I did
I checked all 10 findings against `main` (base b93662a). Eight were already fixed there. Two were still true and are fixed now.

Already fixed on main (evidence, left alone):
1. alert.sh:100-102 counts only paging routes when one is named in ALERT_ROUTES; the log alone gives exit 1.
2. ntfy URL (alert.sh:88) and HEARTBEAT_PING_URL (healthcheck.sh:155) go in through `curl -K -`.
3. alert.sh:39 `cfg_escape` escapes `\` and `"`; used for the SMTP login.
4. backup-drill.sh counts every schema in schemas.sh (includes ranking, pseudo); test "5 tables" covers it.
5. backup-drill.sh:154 `trap cleanup EXIT` is set before the dump; test "a failed pg_dump leaves no file" covers it.
6. backup-drill.sh:274 LOST is a note under `--from-latest`, not a FAIL; test covers it.
7. Accepted known limit (the finding itself says Accept). No change.
10. healthcheck.sh:36 refuses `--alert` with `--fixture` (exit 2).

Fixed now:
- 8. The red drill line now says "the restore drill <time of the latest FAIL line> FAILED: run grep FAIL infra/staging/backups/drill-log.tsv | tail -1". `src_drill_age_cmd` returns `failed <time>`.
- 9. Any `pg_restore:` line on a non-zero exit means the dump is damaged (FAIL). "Unchecked" (SKIP) is only for when pg_restore printed nothing of its own. The "just written" guard is unchanged.

## Files changed
- infra/monitoring/healthcheck.sh
- infra/monitoring/test.sh (two new tests)
- .handover/plmn09-fix1.md

## Tests run
`bash infra/monitoring/test.sh`: Result: 53 passed, 0 failed. Part 3 (real Supabase image) not run: no container here.
No typecheck: shell files only.

## Self-check
Every finding is fixed with a test, already fixed, or accepted. No file outside the list changed.

## Known limits
Finding 7 is an accepted limit. A pg_restore line in another language that does not start with `pg_restore: ` would still be SKIP.

## Blocked on
Nothing.

## Founder said
(nothing yet)
