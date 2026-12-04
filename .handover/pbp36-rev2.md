# Hand-over: pbp36 rev2 (review round 2)

Status: finished
Model and effort: opus, effort high
Base: oracle/pbp36 at 5dc6480 (the fix1 merge)

What I did: Reviewed only the fix diff (`git diff d9e3b7a2 5dc64804`) against round 1's finding 1 and the fix brief's rules. Ran the targeted tests on a scratch local database and 23 attacks of my own. Wrote `.review/pbp36-r2.md`.

Result: `Verdict: fix needed`. Findings 6: 0 blockers, 3 majors, 1 minor, 2 lows. Tests: pass.
- R1 finding 1: not fixed; tested. The round-1 attacks fail as written (pool under 5), but the bypass still works above the thresholds.
- Major 1 (new): the top band equals the pool floor (both 5). With exactly 5 sharing friends, a `5` row names all five.
- Major 2: known limit 1 reproduced (unfollow or block with 6 or more friends). Also found at the band edge 5, and in a passive form: a new friend crossing the 7-day mark shows their saves, with no unfollow or block.
- Major 3: known limit 2 reproduced (4 own accounts recover a friend's whole save list). It also works against a stranger whose `visits` setting is `everyone`.
- Closing majors 2 and 3 fully needs Nilay's decision: a per-friend permission to be counted.

Tests run (scratch PostgreSQL 16, PostGIS 3, pgTAP, pgvector 0.8.7, 59 migrations of 5dc6480 applied from a scratch copy outside the repo):
- pbp36_001: 175 ok, 0 not ok.
- b25_001: 14 ok, 0 not ok.
- 012_deletion: 47 ok, 0 not ok.
- vitest `test/friend-counts.test.ts`: 11 passed.
- My attack script (scratch only): 30 ok, 0 not ok.

Files changed: `.review/pbp36-r2.md`, `.handover/pbp36-rev2.md`. No other path.

Blocked on: n/a

## Founder said

(nothing)
