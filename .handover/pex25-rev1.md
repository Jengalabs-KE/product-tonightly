Status: finished
Model and effort I ran as: opus, high (Mac review seat; one read-only helper read the diff in full, and I checked its findings in the code: the overlap one stands as the major, and the unrun migration is a minor with its tests pending on the server)
Verdict: fix needed (round 1: 0 blockers, 1 major, 7 minors, 2 lows)
The major: a new city's box is registered (even as a draft) with no overlap check, and main's place trigger then gives a new place the first covering city with no order. A neighbouring city's box would take new Nairobi places at random. Fix: refuse overlapping boxes, with a test.
What ran: code reading only. The builder's run: 84 passed, 12 skipped, ruff clean. test_city.py not rerun (packages not installed here). The migration is unrun: pending (server DB) plus the pgTAP test.
Reviewed commit: d3665583
Files changed: .review/pex25-r1.md, .handover/pex25-rev1.md
Branch: oracle/pex25-rev1-mac (from d3665583)

## Founder said
nothing
