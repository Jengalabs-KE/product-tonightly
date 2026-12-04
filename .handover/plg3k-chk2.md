# Hand-over: plg3k, targeted check 2

Status: finished

Model: opus (claude-opus-5-5), effort: high.
Branch: claude/plg3k-chk2-a1-n4rcbd, started from oracle/plg3k (0ac0b616).

What I did: a targeted check of the round 2 fix (removal order in `applyStep1`). The report is in
`.review/plg3k-c2.md`.

Result: Fixed 0, Still open 1, Tests pass.
- Round 2's case and every guest-flag path are fixed.
- Still open: the organiser's Remove on a place that a member flagged first and the organiser then kept goes into
  the queue at that member's old Can't time. With the list at 2, this puts back a place a member was told is off,
  and takes the other one off. Reproduced through the real API with a throwaway test kept outside the repo. Fix
  options are in the report (refusing Remove at the floor is the simplest).
- loop.ts, the two new engine tests and the changed line 178 expectation are all correct.

Tests: engine v2 79 of 79, contracts 16 of 16, plans-cant 18 of 18, all pass.
Set-up (not committed): Postgres 16 at /var/tmp/pgchk2 on port 54422, with PostGIS, pgvector 0.8.0 built from source
and stand-in Supabase schemas. I stopped it at the end.

Files changed: .review/plg3k-c2.md, .handover/plg3k-chk2.md. No code changed.

## Founder said

(nothing)
