# Hand-over: pt3a review, round 1

Status: finished
Run: pt3a-rev1-a1
Model: opus (claude-opus-5-6)
Effort: high
Branch: oracle/pt3a-rev1-a1 (committed here, not pushed, as the brief says)
Report: `.review/pt3a-r1.md`

## Founder said

Nothing. Nobody typed in this window.

## Result

Verdict: fix needed. 12 findings: 0 blockers, 4 majors, 7 minors, 1 low. Tests: pass.

The core works: deleted accounts stay gone, damaged backups are refused, and counts are compared for every table.

The four majors:

1. A guest without an account who deleted their data comes back after a restore, and nothing records who it was.
2. The restored database lacks some rights the source has. The events writer stops working, and functions added by later migrations can be run by anyone.
3. After any `deploy.sh` dump, the health check says OK even with no nightly backup and no deletion list.
4. `deploy.sh` still tells people to restore over live data with no deletion list. This is outside the part's files, so the orchestrator must decide who changes it.

Majors 1, 2 and 3 were reproduced on my own databases or folders. Major 4 was read, not run.

## Tests

- Branch as it is: `test-backup.sh` 63 passed, 0 failed; `test.sh` 59 passed, 0 failed; pgTAP pt3a, 006 and 012 PASS (128).
- Combined with `main` at 55b1cafbd, in a throwaway clone: `test-backup.sh` 63 passed; `test.sh` 76 passed; pgTAP pt3a, 001, pf37a and pfgdel PASS (1942).
- Not run: part 2 of `test.sh` (no Postgres server programs here), photos against a real Supabase Storage, `deploy.sh`, the runbook on staging.

## Left behind

Nothing in the database: my databases are dropped. My scripts and the clone are in the run folder, which is removed when this part ends. Staging was not touched.
