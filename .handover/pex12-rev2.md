# Hand-over: pex12 rev2 (review round 2)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/pex12-rev2-a1-u5391v (base oracle/pex12 at 00d854a)

What I did: reviewed the fix1 diff (`8b66f351..00d854a2`) against round 1's findings. I re-ran round 1's attacks plus new ones on the live writer, and ran the targeted tests. Report: `.review/pex12-r2.md`.

Result: Round 2, 8 findings, 0 blockers, 2 majors. Tests: pass (`250 passed, 76 skipped`; set at 0 of 30 wrong merges, 27 of 30 true merges). Verdict: fix needed.

Round 1's six majors: 1, 2, 3 and 5 fixed. 4 is fixed but too strict (new major 1). 6 is partly fixed (new major 2).

The two majors:
1. `dedupe.py` `pair_ok`: "no verdict" because a fact is missing now counts as "different". A live two-source event is split when a dateless or venue-less post carrying its ticket link arrives. The item goes back to `pending` and its live listing is hidden. I confirmed this on the SQLite store over two nights.
2. `writer.py` `_publish_event`: a removed or taken-down listing that shares the sighting's ticket link (not an event path) within 3 hours is no longer refused when the titles are worded differently. The sighting is published as a new listing, a way round hard rule 1.

Files written: `.review/pex12-r2.md`, `.handover/pex12-rev2.md`. No code changed.

Not run, and a risk: `tests/test_writer.py` on Postgres. There is no PostGIS, pgvector or Docker here. Two of fix1's four new Postgres tests are expected to fail as written: their listing title scores 0.71 against the party, which gives "ask" (finding 3).

## Founder said

nothing
