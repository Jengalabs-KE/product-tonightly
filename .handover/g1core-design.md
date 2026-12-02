Status: finished
Model and effort I ran as: opus, medium

What I did: Rebuilt all 19 G1 core screens in `screens-ios.js` from kit helpers, reading names, places and money from `FRIDAY`. Fixed the audit's blockers and majors: both segmented controls now show a selection, only In is shown by name, hero photos use strong scrims, cards are calmer. Added 18 empty, loading and error screens. Every link target resolves.
Files changed: design/prototype-v2/screens-ios.js, .handover/g1core-design.md

Tests run and result:
- `python3 design/prototype-v2/shoot.py <19 ids + 18 state ids>`: pass. All 37 screens render in light and dark, and I looked at every shot. Shots are not committed.
- `bash design/prototype-v2/check-kit.sh` (screens-ios.js lines):
  - before: rule 4 raw palette token `7 screens-ios.js`; rule 5 inline margin/font/colour/background `125 screens-ios.js`; rules 1, 2, 3, 6, 7 and 8: 0.
  - after: screens-ios.js is on no rule. Totals: rule 4 65 → 58, rule 5 540 → 415, rule 8 still 0.
- `chromium --headless=new … --dump-dom index.html | grep -c 'class="fr '`: `chromium` is not on PATH here, so I ran the same command with `google-chrome`. Result: 216 (108 screens × 2). A Playwright run also showed no page error.
- Link check: I rendered every core screen in both themes and collected each data-go target. All 44 targets exist: activity ask booked booking booking-tracker buzz collection crews event explore explore-up filters guest-done huddle invite its-on me menu new-plan night notif-settings place plan-chat plan-home plan-options plan-share plans privacy profile report reviews saves search seen settings stamp-earned take tonight venue-claim vote-list whatsapp.

Self-check against the brief:
- Audit blockers and majors fixed (finding → change → screen):
  | Finding | Change | Screen |
  | --- | --- | --- |
  | Seg `ov` shows no selection | `seg(['Plans','Crews'],0)` | plans |
  | Seg `ov` shows no selection | `seg(['Even','By item','Custom'],0)` | square-up |
  | Maybe, No reply and Can't shown by name | `ringAv` for In only, plus `ringCount(1,'Waiting')`; It's on and Booked show "Everyone's in" (FRIDAY: Brian said In at 5:40pm); Huddle shows a count, no greyed faces; Square up follows FRIDAY.bill | plan-home, its-on, booked, huddle, square-up |
  | Hero says the same thing 3 times; text unreadable on photo | Two story lines plus faces; `scrim:'strong'` with `pos`; dark poster fades into the background | tonight |
  | Cards carry 3 to 4 grey lines | Name, one meta line, one social or rating line; source line only on Trending; each photo once per screen; weekend sorted by date | tonight (feed) |
  | Sheet rows have 5 lines | 3 lines (name with rating, meta, status with social); sort is `menuBtn`; engineering copy removed | explore |
  | List has no container; thumbs adrift | `.sheet.grouped`, 72 top-aligned thumbs, kit `rank`, one tag per row | explore-up |
  | 7 layers above the fold; duplicate Suggest; no Book button | Name and seal, one meta line, one status and ratings line, 3 actions; badges moved to Details; dock has Pitch plus a plain "Book a table"; one header system | place |
  | Meta line unreadable on the live card | Strong scrim; one tag; subtitles fit on one line | plans |
  | Preview card vanishes in dark; not WhatsApp-like | WhatsApp bubble with link card, raised surface, no-wrap URL; "Votes, private needs, time slots" | plan-share |
  | Five Cobalt targets; 5-step tracker | One filled Lock; Lock early removed; `stepBar(0)` with Picks, It's on, Booked; tally bar removed; "Your pick" header; "I can't make it" moved behind ··· | plan-home |
  | No notes row; message hidden | Notes row; message shown inline; `choice()` for how it's sent; `tillyLine` | booking |
  | Square up cast and money disagree | FRIDAY.bill: KSh 14,600 ÷ 5 = 2,920; Wanjiru gets back 11,680; Kamau and Brian paid; Achieng waiting | square-up |
  | Activity rows heavy | One-line titles and subtitles, sm buttons with 44pt hit areas, no double icons, glass "mark read" button | activity |
  | Rainbow icon tiles | `plainIcon` everywhere; stamp bar labelled; stat bar dropped | me |
  | Guest: no deadline, no opt-out | "Picks close Fri 6pm"; "None of these work for me"; letter badges | guest |
  | Guest-done: no WhatsApp follow | "Get updates on WhatsApp" is the filled button; Done is plain; kit `field()` | guest-done |
  | Cheap minors | Buzz sheet uses `sheetHead` with close on the left; external links show arrow-up-right; huddle has one ghost card and no freshness line; its-on reads "Next: book the table"; booked uses `codeText` and has Cancel on the pass; Jacaranda kept only for Tilly and Maybe | various |
- Guard counts lower and no kit class restyled: see the counts above. The local CSS is injected from screens-ios.js, and every class in it has the `io-` prefix.
- Every screen renders in light and dark with no clipping or overlap: I looked at all 74 shots.
- Empty, loading and error states: tonight-loading, tonight-empty, tonight-error (offline, saved copy), explore-loading, explore-empty, explore-error, place-loading, place-empty (new listing), place-error, plans-empty, plans-loading, plans-error, plan-home-empty, plan-home-loading, square-up-error, activity-empty, activity-loading, activity-error. Me has no state of its own.
- No dead links: see the link check above.
- Scores (mine, out of 10):
  | Screen | Score | Why |
  | --- | --- | --- |
  | tonight | 9 | One story, strong scrim, calm cards, unique photos |
  | explore-up | 9 | Grouped sheet, ranked 72px thumbs, one tag per row |
  | buzz | 9 | Real counts, kit sheet header, a clear source list |
  | explore | 9 | Three readable rows, glass chips, sort menu |
  | place | 9 | Calm header, 3 actions, one header system, plain Book |
  | plans | 9 | Working seg, readable live card, one-line rows |
  | new-plan | 9 | Kit chips and sheet, aligned footnote |
  | plan-options | 9 | Whole-row toggles, two lines per row, step count |
  | plan-share | 9 | Real WhatsApp bubble and link card, both themes |
  | plan-home | 9 | Privacy-safe, one action, 3-step bar, clean picks list |
  | huddle | 9 | Clean card, counts only, one ghost card |
  | its-on | 9 | Calm pass, "Everyone's in", one Tilly line |
  | booking | 9 | Notes, inline message, choice cards |
  | booked | 9 | Pass with code and cancel, everyone in |
  | square-up | 9 | Money agrees, seg works, payback bar |
  | activity | 9 | One-line rows, neutral leads, real targets |
  | me | 9 | Single-colour icons, labelled progress |
  | guest | 9 | Deadline, opt-out, letter badges |
  | guest-done | 9 | WhatsApp follow is the main action, kit field |
- Files changed against main (`git diff --stat origin/main`): `.handover/g1core-design.md | 5 +` and `design/prototype-v2/screens-ios.js | 896 +++---`; 2 files, 533 insertions, 368 deletions (before this hand-over was rewritten).

KIT REQUEST:
- BUG: `index.html` has a page-level `.top` (sticky header) and `body.solo .wrap{display:none}`. They clash with the kit: `li({top:true})` rows vanish in the gallery, and `chips(…,{wrap:true})` hides in solo view. I worked around it with local `io-top` and `io-wrap`. Please rename the kit classes or the page ones.
- BUG: `tag(…, {tone:'tilly'})` picks up the `.tilly` avatar rule (size and font), so the tag breaks. I used tone `maybe`, which has the same colours.
- Add to the kit: `doneDisc` (success tick disc), `kv` (pass key/value grid), the WhatsApp preview bubble (`io-wa`), a 40px neutral round icon lead (`io-ico40`), stamp sizes 32 and 40, a 64px thumb size, and an "everyone's in" line (`allIn`).

Known limits:
- The light Today hero meta line is readable but sits on bright tablecloth highlights.
- Collection tiles and the activity list scroll under the tab bar, as intended.
- The dark offline bar on the Today poster sits on the photo.
- Achieng's birthday and Sunday brunch rows open booking-tracker, which belongs to the plan group.
- The Plans tab unread dot comes from config.js, which I may not edit.
- The `chromium` command in the brief is not on PATH in this container.

What is left or risky:
- The 18 new screen ids add 36 frames to the core board.
- screens-web.js still reads `OPTS` and `placeBody`; their shapes are kept and they now use FRIDAY data (Lantern House pick: Achieng).
- The motion and haptic notes are in code comments.

## Founder said
nothing
