Status: finished
Model and effort I ran as: sonnet, medium
What I did: fixed review round 1 finding 1. MAPILLARY.md now gives the tile route (address, fields, robots 404, 50,000 a day limit, embed address), drops `creator_id`, and states the stop as: the no-people check and thumbnails need graph.mapillary.com (closed); area search does not.
  Added choices (i) no job, (ii) link-only or embed-only tile job, (iii) ask Mapillary, to MAPILLARY.md and to "Waiting on Nilay" in pdmap-build.md. Changed the build verdict to "API host forbidden; tile route open but cannot check people".
Files changed: services/ingest/MAPILLARY.md, .handover/pdmap-build.md, .handover/pdmap-fix1.md
Wiring files touched: none
Tests run and result: git diff --check: clean. No code, so no test suite or linter.
Self-check against the brief:
  - Tile route, fields, robots result, limit, embed address, each linked, dated, marked: MAPILLARY.md section "The tile route"; marked "read by review round 1, 8 Dec 2026" (I did not re-read the pages myself).
  - Stop names no-people check and thumbnails; graph.mapillary.com grep hits read (lines 5, 10, 28, 32, 34, 63, 96, 97, 116): none says area search needs the API host.
  - Choices (i) (ii) (iii) in MAPILLARY.md "Nilay's choice" and in the build hand-over "Waiting on Nilay".
  - creator_id named as a field to drop in MAPILLARY.md.
  - "tile route open" present in pdmap-build.md verdict.
  - Only listed files changed; no code, token or account.
Known limits: pages were not re-read by me; all new facts come from review round 1 (8 Dec 2026).
What is left or risky: findings 2 to 5 left alone as told: (2) section 5 scraping quote is cut short and sits under "forbidden" in the build hand-over; (3) say the robots reading is our cautious one and quote the section 11 opening line; (4) the rate-limit line is now marked read and has the tile limit, but the build hand-over does not mention it beyond the verdict; (5) section 12 summary leaves out the duty to notify vendor-incident@meta.com of any incident.

## Founder said
nothing
