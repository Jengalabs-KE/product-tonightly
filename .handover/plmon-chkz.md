# Hand-over: plmon, targeted check 1 (part chkz)

Status: finished
Model and effort: Opus 5.5, high
Branch: claude/plmon-chkz-a1-ctvpkp
Report: .review/plmon-c1.md

## Result
- Round 2 blocker (fresh drill FAILS on a good backup): **fixed**. Fixed: 1, still open: 0. Tests: pass.
- `bash infra/monitoring/test.sh` with part 2 RUN on local Postgres 16 binaries: "Result: 39 passed, 0 failed" (after fetching `oracle/p2stage` for the deploy.sh comparison; 38 passed with that one comparison skipped before the fetch).
- Part 3 (real Supabase image) NOT run: no Docker daemon in this cloud container, and the script skips part 3 when local binaries exist. Part 3 rests on the fixz hand-over (30 passed on jenga-cloud).
- Red before: the old drill (e2d3dee1) against the new tests gives 7 failures, the account cases among them (red is `schema "auth" does not exist` here, not like for like).
- Own probe: a backup with `users_id_fkey` restored after staging dropped the key gives a loud FAIL, not a false PASS. No scratch database left, staging untouched.

## Notes in the report
- minor: outside foreign keys are read from live staging, not from the backup (false FAIL possible with `--from-latest`, never a false PASS). Suggestion: read them from the dump's post-data.
- low: FAIL instead of NOTRUN if staging stops answering just before the key read.
- low: the dry-run line for the fill leaves out `where id is not null` and the replica setting.
- Round 2 major (dump scope) looks addressed.

## How I tested
- Only throwaway Postgres on a unix socket, made-up rows; nothing ran against staging or live. Temporary worktree and probe databases removed.
- No fix made (report only). Files committed: `.review/plmon-c1.md`, `.handover/plmon-chkz.md`.

## Founder said

(nothing)
