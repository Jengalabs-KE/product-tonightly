# Hand-over: g2rest rev3 (review round 3)

Status: finished
Model and effort I ran as: opus, high
Kind: review, g2rest round 3 (fresh reviewer, did not write this code)
Branch: claude/g2rest-rev3-a1-b77xf4

What I did: Reviewed `oracle/g2rest` (1c1e9af, after fix2) against `main` (3b27c12). I read the fix2 diff for the three round 2 majors, then shot all 36 group screens in light and dark (72 shots) and looked at every one, plus scrolled shots of the fixed screens. Report only, no fixes.

Result: Round 3, 5 findings, 0 blockers, 0 majors. Verdict: minors only. Tests: pass.
- All three round 2 majors are fixed and now score 9: place-android (readable on-photo buttons, dots on a pill), web-place and web-place-390 (Takes list, footer, no white band).
- Nothing else in the group changed or broke.
- New minors: "See all 32 Takes" opens the Write a Take sheet instead of reviews; the same Wanjiru quote shows twice on both place pages; rating cells end in a dangling dot; fix2 shot only 19 of 36 ids; two token fallbacks that never resolve.
- Round 2 minors 4 to 13 are still open. With no blocker or major, review ends; these minors go to OPEN-ITEMS.md.

KIT REQUEST (for the Mac, from this review):
1. `ratingCells()`: an option to put the count on its own line with no " · ", so cells break the same way.
2. Tokens `--space-1-5` and `--radius-full` (or a kit glass pill for carousel dots), which `.g2-m3-dotpill` assumes.

Tests run and result:
- `python3 design/prototype-v2/shoot.py <36 ids>`: 72 shots, fresh timestamps, all looked at. Shots restored with git checkout and git clean; not committed.
- Playwright scrolled shots (place-android 300/700, web-place 700/1200/1800, web-place-390 400/800/1200/1600, web-home 2400/3200), light and dark: no page error.
- Board: index.html rendered 216 frames, no page error, console error or failed load.
- `bash design/prototype-v2/check-kit.sh --list`: 0 lines from screens-rest.js, screens-android.js, screens-web.js on rules 1 to 8.
- Every data-go and go: target in the three files is a registered screen id.
- `git diff --stat origin/main...origin/oracle/g2rest`: only the three screen files plus the part's .handover and .review files.

Files changed: .review/g2rest-r3.md, .handover/g2rest-rev3.md

Founder's instructions: none in this session, so nothing changed because of them.

## Founder said

nothing
