# Hand-over: pdswp rev2 (review round 2)

Status: finished
Model: opus, effort: high

## What I did

Reviewed the fix diff `267bdfe6..origin/oracle/pdswp` (head 2c99a3e7) against round 1's two majors. The report is
`.review/pdswp-r2.md`: 3 findings, 0 blockers, 1 major, 2 minors. Verdict: fix needed.

- Round 1 major 1 (All the Places): fixed in part. The verdict, the per-spider check and the two dropped spiders are
  in the summary, row A1 and row pdatp as asked. But a third Kenya spider, Domino's KE, inherits
  `ROBOTSTXT_OBEY = False` from its parent class, and the host it reads disallows everything in robots.txt. The check
  as written does not say that inherited settings count, so a build job following row pdatp could pass it. That is the
  new major (finding 1).
- Round 1 major 2 (GDELT credit): fixed. The note's quote matches the About page word for word.
- No other verdict or row changed. The five Brief-gen rows still have the same 7 fields each, and all 19 Table A rows
  still have 11 columns.
- Round 1 findings 3 to 6 are not made worse.

## Tests

No test file or code changed, so there is no targeted test.
- `git diff --stat 267bdfe6..origin/oracle/pdswp`: 3 files, only the note
  (knowledge/research/2026-12-08-source-sweep.md), .handover/pdswp-build.md and .handover/pdswp-fix1.md
  (29 insertions, 6 deletions).
- `git diff --check 267bdfe6..origin/oracle/pdswp`: clean (no output).
- Result: Tests: pass.

## Pages re-read (8 Dec 2026, logged out)

Reached:
- https://www.gdeltproject.org/about.html (HTTP 200, after a redirect to gdeltproject.org)
- https://data.alltheplaces.xyz/runs/latest.json and the 28 Nov run's stats/_results.json
- From raw.githubusercontent.com (All the Places, master): locations/settings.py, locations/user_agents.py,
  locations/exporters/geoparquet.py, the spiders rubis_ke, goodlife_pharmacy_ke, naivas_ke, posta_kenya_ke,
  petrocity_ke_ug, dominos_pizza_ke, papa_johns_ke and kenya_commercial_bank_ke, and the parent classes
  dominos_pizza_international, papa_johns_storefinder, agile_store_locator, wp_store_locator and json_blob_spider
- https://order.golo03.dominos.com/robots.txt

Not reached: none.

## Known limits

- Spider code was read from the current master, not from the version used in the 28 Nov run.
- I did not count how many global spiders with Kenya branches use a browser user agent (finding 2). GitHub code search
  is not open to this session for other repositories.
- I did not check the brands' own terms pages; that is part of the per-spider check, which nobody has done yet.

## What is left or risky

- Round 2 is the last round. One major is left: drop `dominos_pizza_ke` now, and widen the per-spider check to the
  whole class chain and to every host the spider requests (finding 1). Until that is fixed, row pdatp is not safe to
  hand to a build job as it stands.
- Minors 2 and 3: name browser user-agent overrides in the check; say in pdatp that the allow-list starts empty and
  that each check is recorded in the hand-over for review.
- Round 1 findings 3 to 6 are still open, as planned.

## Founder said

nothing
