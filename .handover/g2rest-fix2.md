Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 3 majors of .review/g2rest-r2.md (place-android overflow button, web-place rating cells and page end, web-place-390 white band and page end). No minor changed except on lines already touched.
Files changed: design/prototype-v2/screens-rest.js, screens-android.js, screens-web.js, .handover/g2rest-fix2.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 place-android | Buttons now use kit `.m3-ib.on-photo` (local `g2-m3-ph-ib` removed, replaced by own `g2-m3-ib` hook for the scrolled state). Photo requested at 560x300 with `pos:'left 90%'`, so the lamp is cropped out from under the overflow button. Extra kit `scrim top` added. Dots sit on a glass pill `.g2-m3-dotpill` (`--photo-chip`). | place-android light and dark shots looked at: overflow dots on dark photo, dots visible on pill |
| 2 web-place | Cells use `4&nbsp;went`, `32&nbsp;Takes`, `1.2k&nbsp;reviews` so no mid-phrase break. Added "Takes" list (3 Takes), "See all 32 Takes" and the web-home footer (shared `webFoot()`). | web-place scrolled shot (scroll=700): list, link and footer show |
| 3 web-place-390 | `.plain .g2-mweb-top{background:var(--surface)}` removes the white band. Added 2 Takes, "See all 32 Takes" and footer; one under-nav spacer removed. | web-place-390 shots light and dark; scrolled shot shows Takes, Details, footer, then dock |

Tests run and result:
- shoot.py (19 ids, light and dark): pass, 36 files written, no error (shots not committed)
- check-kit.sh --list: 0 lines from screens-rest.js, screens-android.js, screens-web.js (before and after)
- board dump-dom `grep -c 'class="fr '`: 216 (same as the review's 216 frames)
Self-check against the brief:
- Each blocker and major has a fix and a test or quote: yes, table above (0 blockers, 3 majors).
- No file outside the list changed: git diff --stat shows only the three screen files and this hand-over (shots reverted, not committed).
- Hand-over says finished and is pushed.
Known limits: I looked at web-place-390 scrolled in light only, and place-android dark first view; dark scrolled views of web pages not separately viewed. Minors left as written in the review (4 to 13).
What is left or risky: nothing for majors. `.g2-m3-dotpill` fallbacks for tokens `--radius-full`/`--space-1-5` use literal fallbacks; a KIT REQUEST: a kit glass pill for carousel dots.

## Founder said
nothing
