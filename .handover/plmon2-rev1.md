# Hand-over: plmon2 rev1 (review round 1)

Status: finished
Model and effort: opus (Opus 5.5), high

What I did: reviewed `git diff 3e2236e0...e3acdc4b` (oracle/plmon2 at e3acdc4) against the goal: fix the minor findings left after the monitoring merge (restore drill, health check, runbook). Report: `.review/plmon2-r1.md`.

Result: 7 findings, 0 blockers, 0 majors, 3 minors, 4 lows. Verdict: minors only.
- Minor 1: the red drill line points at "the last line" of drill-log.tsv, which is a NOTRUN once NOTRUNs follow the FAIL.
- Minor 2: a backup damaged in the middle (not cut) now shows SKIP with a wrong reason instead of FAIL. Confirmed by hand on Postgres 16.
- Minor 5: restore Case 4 gives no help when the users -> auth.users key cannot be re-added after the restore.
- Lows: the "still being written" reason for BACKUP_FRESH_MINUTES is not true (both writers rename), the runbook's first `tail -3` line, a test comment that says Case 3, and two decision rows that can both be true.

Round 1 was earned: the builder's hand-over has a self-check per finding F1 to F9 with named tests, and pasted count lines.

What ran:
- `timeout 900 bash infra/monitoring/test.sh`: "Result: 51 passed, 0 failed". Part 3 (Supabase image, needs Docker) not run.
- A hand check of pg_restore messages on a throwaway Postgres 16 (script in the session scratchpad, not in the repo).
- No typecheck: no workspace package is changed by the diff. `pnpm install` not run for the same reason.

Files written: `.review/plmon2-r1.md`, `.handover/plmon2-rev1.md`. Nothing else changed. No fixes made (report only).

## Founder said

nothing
