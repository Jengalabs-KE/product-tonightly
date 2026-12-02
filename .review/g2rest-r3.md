# Review g2rest, round 3

Branch `oracle/g2rest` (1c1e9af, after fix2) against `main` (3b27c12). Fresh reviewer, opus, high. I did not write this code. I read only the fix2 diff (329621d..1c1e9af) for the round 2 majors, then shot every group screen to look for anything the fix broke.

Round: 3
Findings: 5
Blockers: 0
Majors: 0
1. [minor] design/prototype-v2/screens-web.js:77,196 "See all 32 Takes" on web-place and on the signed-out web-place-390 goes to `take`, the "Write a Take" sheet. A visitor who wants to read Takes lands in a compose form. Fix: point both to `reviews` (G3's reviews screen exists), or to the Takes tab of the page.
2. [minor] design/prototype-v2/screens-web.js:9,72,195 the same quote shows twice on one page. Wanjiru's "The lamb chops are unreal. Ask for the window table." is in the Friends went card (web-place) or the verified Take card (web-place-390), and again as the first entry of the new Takes list just below. It reads as filler. Fix: give webTakes a different first Take, or skip Wanjiru's in the list.
3. [minor] design/prototype-v2/screens-web.js:70 (kit ratingCells) web-place rating cells still break unevenly: "Friends · 4 went" fits on one line, while "Plansy ·" and "Google ·" end in a dangling dot with "32 Takes" and "1.2k reviews" on the next line. Round 2 finding 2 asked for a value line plus a count line. Fix: drop the " · " and always put the count on its own line (a kit option on ratingCells, KIT REQUEST), or shorten so all three fit.
4. [minor] .handover/g2rest-fix2.md the fix ran shoot.py on 19 ids, not all 36 group ids, and summarised the check output instead of pasting it, while the change touched shared rules (`.plain .g2-mweb-top`, `webFoot`, the on-photo button). I ran the full 36 x 2 set: nothing broke. Fix: next part, shoot the whole group after a shared change and paste the raw counts.
5. [low] design/prototype-v2/screens-rest.js:41 `.g2-m3-dotpill` uses `var(--space-1-5,6px)` and `var(--radius-full,999px)`. Neither token exists in tokens.css or styles.css, so the literal fallbacks always apply, and check-kit cannot see them. Fix: use existing tokens (`--space-1`/`--space-2`, the kit pill radius), or add the tokens on the Mac (KIT REQUEST: a kit glass pill for carousel dots, as fix2 noted).
Tests: pass   (shoot.py rendered all 36 group ids x 2 themes = 72 shots, fresh timestamps, all looked at; Playwright scrolled shots of place-android, web-place, web-place-390 and web-home in both themes with no page error; the board rendered 216 frames with no page error, console error or failed load; check-kit.sh: 0 lines from the three g2 files on rules 1 to 8; every data-go and go: target in the three files is a registered screen id)
Verdict: minors only

## Round 3 earned (decision 144 (6))
- Done when: the brief's "Done when" (in this round's brief and GROUPS.md) lists a test per item. The brief file itself is not in the repo, as round 1 noted. Accepted.
- Tests and lint: fix2 ran shoot.py, check-kit.sh and the board count, and summarised them. It shot only 19 of 36 ids (finding 4). The design hand-over pasted before and after check-kit counts and the diff stat. Accepted with a note.
- Self-check and known limits: fix2 has both (dark scrolled web views not looked at; token fallbacks). Accepted. I looked at the dark scrolled views: fine.

## Round 2 majors, checked
| R2 | Fix in fix2 | Check | Status |
| --- | --- | --- | --- |
| 1 place-android overflow button on the lamp, hidden first dot, local `g2-m3-ph-ib` | Kit `.m3-ib.on-photo`, photo cropped `left 90%` at 560 wide, kit `scrim top`, dots on `.g2-m3-dotpill` | First view light and dark: back and overflow buttons sit on dark wood, both read clearly; all 5 dots show on the pill. Scrolled 300px light and dark: solid top app bar, title and dark icons. `g2-m3-ph-ib` is gone from every file | Fixed. 9 |
| 2 web-place cell break, page stops | `&nbsp;` in the counts, Takes list (3), "See all 32 Takes", `webFoot()` | No mid-phrase break. Scrolled 700 and 1200, light and dark: Takes list, link and footer show, the page ends like web home. Gaps left are findings 1 to 3 | Fixed. 9 |
| 3 web-place-390 white band, empty page end | `.plain .g2-mweb-top{background:var(--surface)}`, 2 Takes, link, footer, one spacer removed | Light first view: no band, top bar matches the white page. Dark: bar matches. Scrolled 400, 800, 1200, 1600: Takes, Details, footer, then the dock with clear space. web-home-390 (not plain) is unchanged | Fixed. 9 |

## What the fix could have broken
- `.plain .g2-mweb-top` is used only by web-place-390; web-home-390 still paints `--bg`, as before.
- `webFoot()` now feeds web-home too: the web-home footer is unchanged (scrolled 3200, both themes).
- No other screen in the group changed; the 72 shots match round 2 apart from the three fixed screens.
- `git diff --stat origin/main...origin/oracle/g2rest`: only screens-rest.js, screens-android.js, screens-web.js plus the part's .handover and .review files. No main change.

## Round 2 minors still open (not counted above; they go to OPEN-ITEMS.md)
Round 2 findings 4 to 13 are unchanged: duplicate Collections photo on web-home, scroll collisions on ask, tilly and the Android poster, guest closed-path loops, web-home-loading jump, Android dark skeleton, Tilly opening at the top, inline px padding in screens-web.js, "1 Plans", back buttons on Me-tab roots, and no plan line on guest out/none.

## Scores (fixed screens; every other screen is as scored in round 2, at 9)
| Screen | Score | Why |
| --- | --- | --- |
| place-android | 9 | Kit on-photo buttons readable on dark wood, dots on a glass pill, clean scrolled bar |
| web-place | 9 | Full page: Takes list, See all, footer; only small copy and link gaps (1 to 3) |
| web-place-390 | 9 | No band, page ends with Takes, Details and footer above the dock |

## Product rules
- Only In by name, Jacaranda only for Tilly and Maybe, one filled primary per screen: still hold. The new Takes list names reviewers on a public page, the same as the existing Friends went card.
- No emoji icons, no local gradients. No secrets, no personal data, no hard-coded paths, no vendor name in the files.
