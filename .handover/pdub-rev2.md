# Hand-over: pdub rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/pdub-rev2-a1-uuio0s (from origin/oracle/pdub at 221117d)
Report: `.review/pdub-r2.md`. Verdict: minors only (6 findings: 0 blockers, 0 majors, 5 minor, 1 low). Tests: pass.

## What I did

- Read round 1 (`.review/pdub-r1.md`), the fix hand-over (`.handover/pdub-fix1.md`) and the fix diff `29c98df1..221117d3` (design and hand-over only).
- Read the B2 decision row (`docs/business/08-business-model.md` section 7 on `origin/oracle/pbb1`), plan 19 row U1 and the states in `plan/20-p3-design-inputs.md` on `origin/oracle/pdin3`.
- Major 1 (free limit took the vote): **fixed**. Opened `plan-people-near`, `plan-people-limit`, `plus-compare`, `plus-upgrade`, `me-plus` and `plans` in light and dark, including the two the fixer did not open. All agree with the row (Tilly reminds 15 free, 40 Plus; everyone joins and votes), all numbers carry Example, the README names option B and the differences left. Grep for vote, voter, guest, 13th, 12th finds nothing that limits voting.
- Major 2 (states matrix): **fixed**, with minors. Opened every matrix cell's shot (the six new screens in both themes; the rest in one theme) and judged each "Not drawn" reason; the per-cell table is in the report.
- Checked with a Playwright script that the map credit on `explore-map-empty` is covered by the sheet (`elementFromPoint` returns the sheet's empty state, not the credit; on `explore-map` it returns the credit).

## Checks run, with output

`timeout 900 python3 design/prototype-v3-data/check.py` (repo root, preinstalled Chromium):
```
journey ok to tap: Today to a trending place and its sources (5 screens)
journey ok to tap: Explore by area to the map to a place (5 screens)
journey ok to tap: What’s on: the events list to a place (4 screens)
journey ok to tap: Tilly limit to the end of the upgrade (5 screens)
journey ok to tap: Group-size limit (joining is never blocked) (4 screens)
journey ok to tap: Settings to the plan comparison (5 screens)
46 screens, 92 shots expected, 10 art files used
PASS
```
`shoot.py` on a copy of the folder in the scratch directory, then a pixel compare against the committed shots: the 32 shots the fix added or changed match exactly (0 differing pixels); the other 60 differ only by font rendering (Mac shots). No shot in the repo was changed.

Part-Token check before each push printed nothing.

## Not run

- No pnpm install, build or test suite (design only, per the brief). No CI.

## Known limits

- The shots not touched by the fix were viewed in one theme only (light or dark), not both.
- Round 1 minors and lows 3 to 17 were not re-reviewed one by one; I only checked whether the fix made any worse (finding 1 is a new case of minors 3 and 4).

## What is left or risky

- Five minors and one low (report findings 1 to 6). None blocks: no screen limits joining, voting or deciding, and no payment is drawn. The one closest to the data-honesty rule is finding 1 (a paused ticket seller is shown live one tap from `events-source-off`).
- Round 1 minors 3, 4, 6, 8 to 17 still stand as left on purpose by the fix.

## Founder said

nothing
