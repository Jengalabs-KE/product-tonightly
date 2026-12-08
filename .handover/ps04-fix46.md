Status: finished
Model and effort I ran as: sonnet, medium
What I did: Took main's DECISIONS.md and re-added only the "Replaced in part by #46" notes on rows 24 and 35 and to-do item 6. Rewrote the 8 Dec section of docs/product/08 to #46 (sources, 12 guardrails, Google key risk for Nilay, what is built), added a 10-row pipeline job table, updated the Freshness table, cost and open points, and fixed r1 minors 1, 2, 3, 4 and 5.
Files changed: docs/product/08-places-data-plan.md, DECISIONS.md, .handover/ps04-fix46.md
Wiring files touched: none
Tests run and result: git diff --check origin/main...HEAD: pass (no output). No code tests (documents only).
Self-check against the brief:
- 8 Dec section names every #46 source and guardrail: "Sources" and "Guardrails" lists in 08, read against the context pack.
- Every job has a row with schedule, kill switch and freshness alert: table has Overture, OSM, Foursquare, venue/event sites (Crawlee, Crawl4AI), Google Maps, TikTok, Instaloader, venue claims, partner feeds, Takes. Unknown names say "set in the build"; thresholds say "proposed".
- No line says #46 sources are forbidden or rule 1 unchanged: grep for "#45", "unchanged until", "get round", "not written yet" on both files. Only hit: 08 line 34, guardrail 6 "does not try to get round it" (the rule itself, not a ban on sources). Also "forbid" at risk 1 is about Google's terms.
- DECISIONS.md vs origin/main differs only in rows 24, 35 and to-do 6 (3 lines changed; diff checked).
- Nothing claimed built that is not: a "What is built" paragraph says only the discovery service (B26) and B27 (off) are on main; the table notes say "Not built" for each #46 job. I grepped services on main for crawlee, crawl4ai, instaloader and found none.
Known limits: Kill-switch names, source tags and Google Maps schedule are "set in the build". Freshness thresholds are proposals. The cost totals were not recalculated. r1 finding 7 (plan/16) is outside my files. The "Kenya listed on TikTok Creative Center" check is left to the build. I did not verify whether the Overture/OSM/Foursquare jobs exist as weekly jobs beyond reading main's discovery README (it shows a nightly schedule); the doc says they are not built as #46 jobs.
What is left or risky: Nilay must decide the 10 Jan fallback and whether to hold a Google Maps key while scraping Google Maps.

## Founder said
nothing
