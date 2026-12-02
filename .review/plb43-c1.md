Check: 1
Fixed: (in progress)
Still open: (in progress)
Tests: pass

Draft, written before the probes finish. Updated as I go.

- Finding 1 (blocker): the two cases in the brief, (a) and (b), are fixed (tests pass on a real database). Probing reruns, held places and unsure matches next.
- Finding 2 (major): leaning still open. Reading the code: no "names match" rule was added, and the "unique across the whole run" count is taken only over the venues still unmatched in this run (load_osm leaves out OSM venues already linked and Overture places already joined), not the whole run. Probing next.
- Tests: `pytest services/ingest/tests`: 66 passed, none skipped. `ruff check`: all checks passed.
