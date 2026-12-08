# Hand-over: plg3m1b rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/plg3m1b-rev2-a1-pea2j3 (from oracle/plg3m1b at e0b0ab6)

What I did: reviewed the fix diff `bccfdf0d..origin/oracle/plg3m1b -- apps` (commit 03e73cce) against round 1's findings, ran the brief's five test files on a local test database, and checked the open points with a throwaway probe (deleted, not committed).

Result: `.review/plg3m1b-r2.md`. 3 findings: 0 blockers, 1 major, 2 low. `Tests: pass` (5 files, 87 tests). `Verdict: fix needed`.
- Round 1 major: fixed for K1 and K2 (the cutoff and the lock). But K3 ("friends stop suggesting") in `timers.ts` still counts from `created_at`, so after an older Plan is moved to tonight every friend's suggestion is refused while the card shows a cutoff hours ahead. Reproduced on the database. This is the new major (finding 1); the fix needs `timers.ts` in its files.
- Minor 3 (table keeps its offset) and minor 7 (slot limits): fixed.
- Low: a comment in `loop.ts` says only K1 reads the new start time (K4 does too, rightly); a table that does not fit the new window goes to its start (shown in the venue text).

Files changed: `.review/plg3m1b-r2.md`, `.handover/plg3m1b-rev2.md`. No code changed.

Test database (outside the repo): Postgres 16 on 127.0.0.1:54422, data in `/tmp/tonightly-pg/data`, PostGIS 3.4.2, pgvector 0.8.0 from the PGXN source, stand-ins for the Supabase schemas and roles, all 59 migrations applied.

## Founder said

(nothing)
