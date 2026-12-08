# Hand-over: plg3s2b rev2 (review round 2)

Status: finished
Model and effort I ran as: opus (Opus 5.5), high
Branch: claude/plg3s2b-rev2-a1-8337yk, based on origin/oracle/plg3s2b (ea42438)

What I did: reviewed the fix diff since round 1 (24b4fc7f..origin/oracle/plg3s2b). Report: `.review/plg3s2b-r2.md`.

Result:
- Round 1's major (finding 1): fixed. Re-ran the attack (table 8pm, confirmed 3pm, ask 4:45pm, timer 5pm) against the
  real `askDueAt` and `planAskLapse` and traced it through the worker: the ask lapses at 5pm.
- Findings: 3 (0 blockers, 0 majors, 1 minor, 2 low).
  1. minor: a table confirmed or deposit marked after an ask does not move its timer, so the ask shows "open" for up
     to 30 minutes past K16. It always lapses in the end, and no wrong decision follows.
  2. low: `createAsk` reads `repick_close_at` twice (duplicate query).
  3. low: the database case "booking cancelled between the ask and its timer" does not build the case it names.
- Tests: pass. The four apps/api tests passed (4 files, 34 tests), and apps/api typecheck is clean.
  `plans-repick-asks` and `plans-lifecycle` database tests: not run, needs the database (no Docker daemon here). I read
  them against `supabase/migrations/` and found nothing that would fail.
- Verdict: minors only.

Files changed: .review/plg3s2b-r2.md, .handover/plg3s2b-rev2.md. Nothing else.

What is left: the database tests should be run once on jenga-cloud. Finding 1 needs the bookings module (outside this part)
if it is to be fixed.

## Founder said

(nothing)
