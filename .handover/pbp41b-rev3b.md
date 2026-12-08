# Hand-over: pbp41b rev3b (review round 3, attempt 1)

Status: finished
Branch: claude/pbp41b-rev3b-a1-ny9h2q (started from origin/oracle/pbp41b at 4357b343)
Model and effort: opus, high
Report: .review/pbp41b-r3.md (Round: 3, replaces the earlier conflict-only text)

## Founder said

Nothing. Nilay typed nothing in this session.

## Result

- Findings: 3, all minor. Blockers 0, majors 0. Verdict: minors only. Tests: fail.
- Round 1 majors 1 and 2 and round 2 majors 1 and 2 are fixed on the final branch, shown by probes on the branch and on
  main and by the pgTAP parts named in the report.
- Tests: fail because `packages/ranking/sql-tests/b25_001_rights_test.sql` fails 2 of 14 on the branch and on main. Two
  functions from main's pex_01 are missing from its lists (finding 1). The good-for code is not at fault, but the file is
  in this task's list and was last edited by it. The other three files pass: good-for 468 of 468, coverage 1563 of 1563,
  deletion 49 of 49.
- Finding 2: a domain takedown keeps good-for rows from the domain's sources when they carry no link on the domain, and
  a Fact chip resting on them stays public. Finding 3: the door's family-off and future-date refusals can be skipped by
  a direct service-key insert.
- Main moved to 5da80a5 after the brief (a6ffc6bd). No main commit after d9c50c18 touches `supabase/` or
  `packages/ranking/`. Main's copy of `pbp_good_for_test.sql` still has the plan miscount that fixm fixes.

## How the tests ran

Docker daemon started in this session; image `supabase/postgres:17.4.1.054` on port 5185, plus a test-only stand-in
(not committed) for `auth.jwt()`, the missing `storage.buckets` columns and `realtime.messages`, `topic()` and `send()`.
All migrations were applied in name order, then `supabase/seed.sql`. Runner: `supabase/pg_prove:3.36`. The container
was removed at the end. No GitHub Actions, no full suite.

## Files changed

- .review/pbp41b-r3.md
- .handover/pbp41b-rev3b.md

## Next

A fix part for finding 1 (two names in b25_001) at least, so that the targeted tests pass. Findings 2 and 3 are minors
for the owner to fix or record.
