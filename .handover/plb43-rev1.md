# Hand-over: plb43 rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5 (opus), effort high
Branch: claude/plb43-rev1-a1-qka5zw (reviewed oracle/plb43 at 0c126c3 against main at 3b27c1240)

What I did: reviewed the OpenStreetMap import and matcher (services/ingest: osm.py, match.py, cli.py, run-nairobi.sh, tests) against the brief's Done-when lines and the repo rules. The report is `.review/plb43-r1.md`.

Result: fix needed. 9 findings: 1 blocker, 2 majors, 3 minors, 3 lows.
- Blocker: the next OSM run brings back a place that staff removed after a takedown. It adds it again as a new live place and moves the OSM ID onto it. Reproduced on the fixtures against a real database.
- Major: venues whose names differ only by a type word ("Sky Bar" / "Sky Restaurant") are merged automatically.
- Major: a website or phone number shared by a whole chain turns a same-name branch pair up to 250 m apart into an automatic merge.

Tests: pass. `pytest services/ingest/tests` gave 49 passed with no skips (database tests ran on a local Postgres 16 + PostGIS with all repo migrations), and `ruff check` passed. The report says how the database was set up and what was not run.

Files changed: .review/plb43-r1.md, .handover/plb43-rev1.md. No code changed (report only).

## Founder said
nothing
