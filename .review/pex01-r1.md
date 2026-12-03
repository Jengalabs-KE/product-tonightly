# Review: pex01, round 1 (Explore source facts note)

IN PROGRESS: first findings only. Counts and spot-checks are updated as the review goes on.

```
Round: 1
Findings: 2
Blockers: 0
Majors: 2
1. [major] knowledge/research/2026-12-explore-source-facts.md:25 Rows 5, 8, 10, 13, 21, 22, 23 and 24 record "no" for addresses that do not exist (the host names do not resolve). The site was never asked, so "no" is a wrong result for the real organisation. Fix: find each organisation's real address, re-check it, or mark the row "address not found, not checked".
2. [major] knowledge/research/2026-12-explore-source-facts.md:15 Four of the six [U] marks in section 2 have no row (affiliate partner APIs, "free to join, paid by commission", cinema times and match screenings, Ticketmaster Kenya coverage), and "free model tiers" was not checked. Fix: add a row for each.
Tests: pass
Verdict: fix needed
```

## [U] marks
To come.

## Spot-check
To come.

## For the merge seat
Tip reviewed: d3b01db1. Do not merge yet: fix first.

## Not checked
To come.
