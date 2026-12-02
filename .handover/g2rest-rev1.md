Status: finished
Model and effort I ran as: opus, high
Kind: review, g2rest round 1 (fresh reviewer, did not write this code)

What I did: Reviewed `oracle/g2rest` (73feb2b) against `main` (3b27c12, after the G0 kit). Shot all 18 brief screens and the 16 state screens with shoot.py, light and dark (68 shots), and looked at every one. I also took scrolled shots of the long screens with Playwright. Checked the audit 01 items, check-kit, the data-go targets and the product rules. Report only, no fixes.

Result: Round 1, 21 findings, 0 blockers, 6 majors. Verdict: fix needed. Tests: pass.
- Majors: guest "I can't make it" and "None of these work" lead to "You're in" (1). The closed guest page names the In list and calls the visitor "you" (2). Four screens are below 9: seen 8.5 (3), web-place 8 (4), web-home 8.5 (5), place-android 8.5 (6).
- Every blocker and major from audit 01 (rest, Android and web) is fixed.
- New kit collision: `chips({wrap:true})` emits `.wrap`, which index.html hides in single view and shots (finding 7). It is the same kind as the builder's KIT REQUEST 3.

KIT REQUEST (for the Mac, from this review):
1. `.chip.react.on b{color:var(--primary-text)}`: the count on a selected reaction is invisible today.
2. Rename `chips` wrap class `wrap` to `wr` (index.html hides `body.solo .wrap`).

Tests run and result:
- `python3 design/prototype-v2/shoot.py <34 ids>`: 68 shots, all rendered (fresh timestamps checked). Shots not committed.
- Board: Playwright opened index.html. 212 frames, no page error. Each of the 34 ids, both themes: no page error.
- `bash design/prototype-v2/check-kit.sh --list`: 0 lines from the three g2 screen files on rules 1 to 8.
- `git diff main...oracle/g2rest --stat`: only screens-rest.js, screens-android.js, screens-web.js and .handover/g2rest-design.md.

Files changed: .review/g2rest-r1.md, .handover/g2rest-rev1.md

Founder's instructions: none in this session, so nothing changed because of them.

## Founder said
nothing
