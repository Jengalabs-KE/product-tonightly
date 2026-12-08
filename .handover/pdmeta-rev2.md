# Hand-over: pdmeta rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/pdmeta-rev2-a1-v5h6z5
Reviewed: `git diff 6c76bacc 4efe8daf` (the fix1 merge on oracle/pdmeta). The report is `.review/pdmeta-r2.md`.

## Founder said

Nothing. Nilay typed nothing in this session.

## Result

- Round 1 majors:
  - R1-1 (discovery purge on Postgres): fixed.
  - R1-2 (`record_buzz` execute for the discovery role): fixed.
  - R1-3 (single-item takedown): partly fixed.
- New findings: 8 in all, 0 blockers, 2 majors.
- Major 1: the per-item and retention deletes run only when the source could call Meta. Switched off, paused in the console or without a token, nothing is deleted.
- Major 2: the existing `b25_001_rights_test.sql` will fail on the server. Four new functions granted to service_role are not on its exact list.
- Minors: findings 3 to 7. Low: finding 8.
- Tests: pass (`73 passed, 31 skipped`). Without the fix, 9 of the 10 new tests fail.
- Not run (no database): `pdmeta_001_hashtag_buzz_test.sql`, `b25_001_rights_test.sql` and the 31 Postgres-marked tests.
- Verdict: fix needed.

## Notes

- I changed no code. Commits hold only the report and this hand-over.
- To check whether the new tests fail without the fix, I put two source files back to 6c76bacc for one test run. I restored them right after, and the tree is clean.
- The two probes are scratch tests outside the repo and were not committed.
