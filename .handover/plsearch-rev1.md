Status: finished
Model and effort I ran as: opus, high

What I did: Reviewed `oracle/plsearch` against main at c65455dd5 (round 1). Round 1 was earned. Ran lint, typecheck and tests for web and mobile, plus the separate web search tests: all pass.
Report: `.review/plsearch-r1.md`. Round 1, 12 findings: 0 blockers, 2 majors, 7 minors, 3 lows. Tests: pass. Verdict: fix needed.
The two majors:
1. The phone app has no route to the new search screen.
2. Web cards and the Right Now note say "N min away" or "within 30 minutes" as if measured from the person, but travel is measured from the city centre or an area's centre.

Files changed:
- .review/plsearch-r1.md
- .handover/plsearch-rev1.md

Tests run and result: see the report's "Checks I ran". Web 139/139 (13 files); mobile 408/408 (24 files); web search 19/19; lint and typecheck clean. No run against the live route (no ranking schema in the shared DB).

Known limits: I did not run the screens against a real database and API. The route-side findings (2, 6, 9) come from reading `ranking.search` and the API handler.

What is left or risky: The two majors need a fix round. Finding 1 needs files outside the build part's list (`apps/mobile/app/`, an Explore or Tonight entry).

## Founder said
nothing
