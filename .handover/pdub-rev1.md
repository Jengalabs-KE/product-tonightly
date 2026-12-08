# Hand-over: pdub, part rev1 (review round 1)

Status: finished
Model and effort I ran as: opus, effort high (fresh cloud session; did not write the design)
Branch: claude/pdub-rev1-a1-fc5pkh, started from origin/oracle/pdub at 3ca55ece

What I did: reviewed `design/prototype-v3-data/` (branch oracle/pdub against e85520bc) to the pdub build brief, plan 19
rows U1, B2 and B3, the B2 decision row (oracle/pbb1, docs/business/08-business-model.md v2), the payment design
(oracle/pbb3, docs/product/23) and plan/20 (oracle/pdin3). Report: `.review/pdub-r1.md`.

Result: Round 1, 17 findings: 0 blockers, 2 majors, 10 minors, 5 lows. Tests: pass. Verdict: fix needed.
- Major 1: the free plan takes the vote away from the 13th person. That breaks "a limit never blocks deciding" and
  contradicts the B2 row, which limits the people Tilly messages instead.
- Major 2: the states matrix points several cells at screens that do not show that state (trending error, place page
  error, source-off for Explore and Events, empty trending, map empty and offline).
- Round 1 was earned (definition of done with a test per item, results in the hand-over, self-check and known limits).

Tests run:
- `timeout 900 python3 design/prototype-v3-data/check.py`: PASS (40 screens, 80 shots, 10 art files, 6 journeys tap through).
- `shoot.py` on a scratch copy (not in the repo): the new shots match the committed ones apart from font rendering.
- All 80 committed shots viewed, light and dark.

Files changed: `.review/pdub-r1.md`, `.handover/pdub-rev1.md` (both new). Nothing else.
Report only; nothing fixed.

## Founder said

nothing
