# Hand-over: plb43 rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5 (opus), effort high
Branch: claude/plb43-rev2-a1-8fbwke (reviewed oracle/plb43 at a9c8131; fix diff 0d53426..a9c8131; main at 3b27c1240)

What I did: checked each round 1 blocker and major against the fix and its tests, looked for anything the fix broke, and probed the takedown and matcher rules on a real database. The report is `.review/plb43-r2.md`.

Result: fix needed. 5 findings: 1 blocker, 1 major, 3 minors.
- Blocker: a takedown is still undone. A venue removed before its OSM twin was ever linked (for example, every takedown done before the first OSM run), or one that comes back under a new OSM ID, is inserted again as a new live place. Removed places are not match targets. Reproduced on the fixtures.
- Major: a chain's website or call-centre number still merges two different branches when the names differ by a branch suffix ("KFC" vs "KFC Sarit Centre", 220 m). Round 1's major 3 is fixed only for identical names.
- Minors: a shared hotel contact overrides the type-word clash; the new-match path adds OSM values to a place under an open takedown; the loader ignores a paused or opted-out `osm` source (this was there before the fix).
- Round 1's type-word major is fixed, with tests. The fix broke nothing I could find.

Decision 144: this normal build's round 2 still finds a blocker, so Nilay is told. The blocker and the major each go to one fix and one targeted check.

Tests: pass. `pytest services/ingest/tests` gave 57 passed with no skips (database tests on a local Postgres 16 + PostGIS with all repo migrations). With the round 1 code put back it gave 6 failed, 51 passed. `ruff check` passed. Not run: the repo-wide pnpm turbo suite (the change is Python in services/ingest only).

Files changed: .review/plb43-r2.md, .handover/plb43-rev2.md. No code changed (report only).

## Founder said

nothing
