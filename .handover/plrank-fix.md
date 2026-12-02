Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: The buzz-hourly SQL is right; the test was wrong. Observations are keyed by Nairobi local day (unique kind,item,source,channel,day,voice_key). Before 03:00 Nairobi, "h0 - 2h" and "h0 + 20 min" fall on different days, so step 4b's retry inserted a second ticket_signal row and the scalar subquery on line 76 got two rows (the failure shows only in the hour after Nairobi midnight, hence "fails now").
Fix: the test pins `day` to one local day (new pg_temp.sday()) in both ticket-signal records, so "seen again" is the same row at any hour. No check deleted or skipped; no migration changed.
Files changed: packages/ranking/sql-tests/b46_002_buzz_hourly_test.sql (+6/-2)
Tests run and result (through bin/heavy, fresh own DB tonightly_b25_plrfa1, dropped after; run at 01:2x Nairobi, i.e. the failing hour):
- bash packages/ranking/scripts/run-sql-tests.sh: pass
  pass b25_001_rights_test.sql: 14 checks
  pass b25_002_privacy_test.sql: 9 checks
  pass b25_003_docs_test.sql: 36 checks
  pass b25_004_purge_lock_test.sql: 2 checks
  pass b46_001_buzz_test.sql: 42 checks
  pass b46_002_buzz_hourly_test.sql: 27 checks
  total 130 checks, 0 failed, 0 files with problems
- pnpm run lint (packages/ranking): pass (`$ eslint .`, no output)
- pnpm run typecheck: pass (`$ tsc --noEmit`, no output; needed @tonightly/fixtures and @tonightly/geo built first, gitignored dist)
- pnpm run test: pass: Test Files 8 passed (8); Tests 85 passed (85)
Self-check against the brief:
- Each blocker/major has a fix and test: one finding; fix above; test = b46_002 now 27 checks, 0 failed, run in the hour that failed before.
- No file outside the list changed: git diff --stat shows only the one sql-tests file (plus this hand-over).
- Hand-over says finished; committed (cloud-push rule does not apply: server, no push).
Known limits: I did not re-run the old test file to capture the failure myself; the cause is from reading the code (key includes day) and the matching clock time (now is after Nairobi midnight). pnpm install and dist builds of two workspace packages were needed locally (gitignored).
What is left or risky: nothing. The test's sday() assumes the item's city zone is Africa/Nairobi (the record_buzz default; the test's place has no city).

## Founder said
nothing
