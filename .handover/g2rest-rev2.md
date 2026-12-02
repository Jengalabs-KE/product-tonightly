Status: finished
Model and effort I ran as: opus, high
Kind: review, g2rest round 2 (fresh reviewer, did not write this code)

What I did: Reviewed `oracle/g2rest` (56319b5, after fix1) against `main` (3b27c12, which has the G0 kit). I shot all 36 group screens with shoot.py, light and dark (72 shots), and looked at every one. I also took scrolled shots of the long screens with Playwright, and checked the round 1 findings, the audit 01 items, check-kit, the data-go targets and the product rules. Report only, no fixes.

Result: Round 2, 13 findings, 0 blockers, 3 majors. Verdict: fix needed. Tests: pass.
- Majors: three screens are still below 9.
  - place-android 8.5: the overflow button still sits on the bright lamp (round 1 finding 6, half fixed).
  - web-place 8.5: a rating cell breaks with "Takes" alone on its own line, and the page stops with no Takes list and no footer.
  - web-place-390 8.5: in light mode a white band sits under the top bar (it came in with fix1), and the page ends in blank space.
- Every other screen is at 9. All round 1 majors except finding 6 are fixed. All audit 01 blockers and majors for these screens are still fixed.
- New since fix1: the web-home Collections row shows the same photo twice (finding 4), and the white band on web-place-390 (finding 3).

KIT REQUEST (for the Mac, from this review):
1. Make check-kit scan inline `padding` and `style:` size options in screen files, and any CSS block injected from a screen file. Today it misses them (finding 10).
2. photos.js: `skyline` and `saffronRoom` share one Unsplash id. Give them different photos, or drop one key.

Tests run and result:
- `python3 design/prototype-v2/shoot.py <36 ids>`: 72 shots, all rendered (fresh timestamps). Shots restored with git checkout and git clean; not committed.
- Board: Playwright opened index.html: 216 frames, no page error, no console error. Each of the 36 ids in both themes in single view: no page error.
- `bash design/prototype-v2/check-kit.sh --list`: 0 lines from the three g2 screen files on rules 1 to 8.
- data-go targets in the three files compared with every registered screen id: none missing.
- `git diff main...oracle/g2rest --stat`: only screens-rest.js, screens-android.js, screens-web.js and the part's .handover and .review files.

Files changed: .review/g2rest-r2.md, .handover/g2rest-rev2.md

Founder's instructions: none in this session, so nothing changed because of them.

## Founder said
nothing
