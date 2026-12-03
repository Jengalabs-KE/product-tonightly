Status: finished
Model and effort I ran as: sonnet, medium
What I did: Edited the Explore spec for Nilay's 4 Dec 2026 answers: bars and clubs are a thing to do (eleven kinds, new kind `Bars and clubs`), list target about 71 rows with about 40 at night and no day trips.
Also set the map point source (cited page or OSM/Overture, no paid geocoder) and the free rule (only where the source page says so; default until Nilay decides).
Fixed the one worked Ask that called a rooftop bar a place.
Files changed: docs/product/20-explore-and-things-to-do.md, .handover/pexspec-fix1.md
Wiring files touched: none
Tests run and result: grep -nE "120|ten kinds|10 kinds" on the spec: the only `120` hits left are migration timestamps and the `pex20`/`pex24` etc. rows (e.g. `20261206120000`), none about this list; no "ten kinds" or "10 kinds". grep for `71`: lines 9 and 114 read "about 71".
Self-check against the brief:
- Bars and clubs as one of eleven kinds, with the restaurant and dated-night rules: part 1 "What a thing to do is", the side-by-side table and "The eleven kinds" (read once end to end).
- No 120 or ten kinds about this list: grep above.
- Target about 71, about 40 at night, no day trips: D6 line and "Where things to do come from" row (`pex05` kept).
- Free rule and point source: fields table rows "Area and point" and "Price band".
- Only two files changed: this hand-over and the spec.
Known limits: `git diff --stat origin/main` could not be run (no origin/main ref in this clone); the branch base is 0d35a48 and only these two files were touched.
What is left or risky: the build plan's pex05 row (`plan/PLANSY-BUILD-PLAN-2026-12-03.md`) and the Explore plan still say 120 / 40 / 40 / 20 / 20; pex20 and pex22 must accept the new kind `Bars and clubs`; what proves "free" is still open for Nilay. Not changed here.
Blocked on (only if blocked): n/a

## Founder said
nothing
