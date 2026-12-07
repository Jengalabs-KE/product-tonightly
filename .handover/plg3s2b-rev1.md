# Hand-over: plg3s2b rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/plg3s2b-rev1-a1-rut0js (based on origin/oracle/plg3s2b at 24b4fc7)

## What I did

Reviewed round 1 of plg3s2b ("Ask for another place" on a locked plan) against the build brief and plan/12 1.6 to 1.8.
Report: `.review/plg3s2b-r1.md`.

- Round 1 was earned (test per "Done when" case, tests run and written up, self-check and known limits in the hand-over).
- Findings: 4. Blockers 0, majors 1, minors 3. Verdict: fix needed.
- The major: an ask made after a post-lock table confirmation never lapses (the K17 timer fires at the live K16, but
  `lapseAsks` only checks 30 minutes and the stale stored K16).
- Tests: pass for everything that ran (api pure, route-table, coverage, wire: 29; notify: 221; contracts: 23; api tsc
  and eslint clean). Not run, needs the database: `test/contract/plans-repick-asks.test.ts` and
  `test/contract/plans-lifecycle.test.ts` (no Docker daemon or Supabase stack here). I read their inserts against the
  migrations and found nothing that would fail.

## Next

A fix round for finding 1 (and the minors if wanted), then run the two contract files on jenga-cloud.

## Founder said

(nothing)
