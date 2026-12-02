Round: 2
Findings: 18
Blockers: 0
Majors: 0
1. [minor] tonight (screens-ios.js:95) The This weekend shelf still cuts off two lines on one card: the name "Afro House Sundown…" and the social line "Wanjiru and Kamau g…", which loses the verb. Fix: show the name on up to 2 lines, or use a shorter name; write the line as "Wanjiru, Kamau going".
2. [minor] tonight, plans, plan-home, huddle, activity The status bar says 6:42, but the countdown says "closes 6pm (2h 18m)". That only works at 3:42pm. Booked ("Confirmed … at 6:21pm") is right for 6:42, so the story's clock changes between screens. The cause is in kit.js (`sbar` defaults to '6:42'; `FRIDAY.timeLeft` is '2h 18m'). Fix: pass a time to `sbar(false, '3:42')` on the screens before 6pm, or ask the kit for a `FRIDAY.now` (KIT REQUEST).
3. [minor] buzz, tonight (screens-ios.js:88), explore-up:170, explore:229, activity:494 The chips say "150+ mentions" and the sheet says "150". The 150 also counts 38 Plansy saves as "mentions". Saffron's chip says "90+" and its sheet says "90". Fix: show the same number on both ("150 mentions"), and either label the headline "posts, saves and mentions" or leave saves out of the sum.
4. [minor] buzz (dark) The source list is still the same colour as the sheet, so it has no container (round 1 #9). The footnote is cut off under the dock fade on the Kanzi sheet. Fix: put the group on `--card-raised` in dark, and add bottom padding so the footnote clears the dock.
5. [minor] explore (screens-ios.js:229) Kanzi still reads "Opens 5pm" under "Open now" at 6:42 (round 1 #7). Fix: "Open till 1am".
6. [minor] explore-up The list is still headed "Rising this week in Westlands" but shows Kilimani places. Saffron Yard (90 on its own sheet) is missing while Ember & Ash at 90+ ranks 3rd (round 1 #8). Fix: "Rising this week near you", and add Saffron or change the count.
7. [minor] place (screens-ios.js:240) The buzz chip is a 24px-high tap target (round 1 #10). Fix: wrap it in a kit control that has a 44pt hit area.
8. [minor] screens-ios.js:12-61 The local CSS is a template string inside the screen file, so `check-kit.sh` never scans it. It still has a px radius (`.io-behind` 44px) and px glyph sizes (round 1 #11). Fix: move it to a `styles-ios.css` that the guard scans, and use tokens.
9. [minor] screens-ios.js:147, 199, 277, 348, 530 `ph()` is still called with two `cls` keys (`cls:''` … `cls:'io-top'`) (round 1 #12). The new `buzzSheet` copied the pattern. Fix: remove the duplicate key; use `top:true` where glass buttons sit on the photo.
10. [minor] new-plan (screens-ios.js:305-307) The backdrop is still a black strip, and there is still no "Step 1 of 3" to match steps 2 and 3 (round 1 #13). Fix: put the home screen, scaled, behind the sheet, and add the step count.
11. [minor] plan-options (screens-ios.js:323) Lantern House's subtitle still wraps ("Wanjiru / loved it") (round 1 #14). Fix: "KSh 1,800 · Wanjiru's pick", or drop the cuisine.
12. [minor] plan-home (screens-ios.js:356, 366) The deadline still appears twice, under the step bar and under the dock (round 1 #15). Fix: keep one.
13. [minor] booked Share still appears twice (the glass button and the Share circle), and the mark on the pass photo has no label (round 1 #16). The code still looks like monospace. Fix: drop one Share; label the mark or remove it.
14. [minor] square-up (screens-ios.js:465) Wanjiru's row still shows the label "Gets back" big and bold and the amount KSh 11,680 small and grey (round 1 #17). Fix: make the amount big and the label small.
15. [minor] states The counts still disagree (round 1 #18): plan-home-empty says "0 in · 4 waiting" for a crew of 5 that the organiser started; explore-empty shows "Filters 4" next to "Clear 3 filters"; activity-empty and activity-loading show "Plans 3" over "You're all caught up"; on tonight-error in dark, the offline bar sits on the photo. Fix: make each pair agree, and put the offline bar on a solid surface.
16. [low] huddle (screens-ios.js:381) The page dots light up the 2nd of 4 while the first card shows. Fix: light the first dot.
17. [low] screens-android.js:41, screens-web.js:23 Android's place page still says "90+ mentions" and opens Kanzi's `buzz` sheet, not `buzz-place`. Those files belong to other groups, so this is for the orchestrator to pass on, not for g1core.
18. [low] process The fix hand-over tested activity only by reading the code, with no shot, and quoted only the last lines of the guard output, not the full output that round 1 #19 asked for. This review re-shot activity and the guard; both are fine.
Tests: pass   (shoot.py rendered all 19 brief ids plus buzz-place, the 5 Today scroll shots and the 18 state ids, in light and dark; the index.html board loaded in Playwright with 218 frames and 0 page errors; every data-go on the 20 core ids leads to a screen that exists; no zero-size photos; nothing in the group's own content is under 12px)
Verdict: minors only

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| tonight | 9 | Calm hero with a strong scrim and one story. The "+1" is gone, and the Tonight and Trending shelves fit. One weekend card still cuts off its text (minor 1) |
| explore-up | 9 | Grouped sheet, ranked 72px thumbs, kit tags. The area label is wrong (minor 6) |
| buzz | 9 | The headline now adds up from its rows (41+58+44+1+6 = 150), and each place has its own sheet. The dark group has no container (minor 4) |
| buzz-place (new) | 9 | Saffron's own sources, which add up to 90; the footnote is fully visible |
| explore | 9 | Three readable rows, glass chips, clean map. "Opens 5pm" (minor 5) |
| place | 9 | One meta line, one ratings line, 3 actions, a plain Book link, and the buzz chip goes to Saffron's sheet |
| plans | 9 | The segmented control works; the live card shows 4 faces for "4 in · 1 waiting"; the row fits on one line; crews are no longer shown twice |
| new-plan | 9 | Kit chips and a clear Tilly path. Black backdrop strip (minor 10) |
| plan-options | 9 | Whole-row toggles and the count in the button. One subtitle wraps (minor 11) |
| plan-share | 9.5 | Convincing WhatsApp bubble and link card in both themes |
| plan-home | 9 | Only In shown by name, one filled action, 3-step bar. The deadline appears twice (minor 12) |
| huddle | 9 | Saffron Yard is now Tilly's pick with "Fits all 5 diets", which matches It's on and Booking. The card fills the stack. Dot index is off (low 16) |
| its-on | 9 | Calm pass, "Everyone's in", one Tilly line, clear next step |
| booking | 9 | Notes row, the message shown inline, private diets explained |
| booked | 9 | Clear pass with code and cancel. Share appears twice (minor 13) |
| square-up | 9 | Money matches FRIDAY, the segmented control works, the payback bar is clear. "Gets back" hierarchy is inverted (minor 14) |
| activity | 9 | The invite is now Salsa Social on Thu 8pm, which matches Kamau's feed row, and "reply by 9pm" is in the future. Neat one-line rows |
| me | 9 | One-colour icons, labelled stamp progress |
| guest | 9 | Both 72px option photos render and line up. Deadline, opt-out and letter badges are there |
| guest-done | 9 | "Get updates on WhatsApp" is the one main action; kit field with a clear privacy line |

## Round 1 majors: status

| Round 1 major | Status | How I checked |
| --- | --- | --- |
| 1 guest photos at 0×0 | Fixed | guest light and dark shots; DOM scan finds no zero-size `.pho` on any core id |
| 2 buzz not from real counts; hard-wired to Kanzi | Fixed | `BUZZ` rows add up to the headline (150, 90); place's chip opens `buzz-place`. The "150+" vs "150" mismatch is left (minor 3) |
| 3 tonight truncation, "Free" twice, "+1" face | Fixed on the Tonight, Trending and New shelves; one weekend card still cuts off (minor 1) | tonight, feed1 to feed4 shots |
| 4 plans: two-line row, "+1", crews twice | Fixed | plans shots |
| 5 huddle: Tilly's pick on the wrong place, empty lower third | Fixed | huddle shots; the card now matches the FRIDAY storyline |
| 6 activity: invite to a booked brunch, deadline in the past | Fixed | activity shots; matches the Today feed ("Kamau is going to Salsa Social, Thu 8pm") |

## Audit 01 (core) blockers and majors: status

All 4 blockers and every major in the core part of audit 01 stay fixed: the plans and square-up segmented controls, only In shown by name, the tonight hero and scrim, feed density, explore rows, the explore-up container, place layers and Book, the plans live card, plan-share in dark and as a WhatsApp bubble, plan-home targets and its 3-step bar, booking notes, the square-up cast, activity rows, me icons, guest deadline and opt-out, and the guest-done WhatsApp follow. I found no regression in this round's diff (098a376..40fdf57).

## Product rules

- Only In shown by name: holds on plan-home, plans, tonight, huddle, its-on, booked and guest. Waiting is a count ("1 more", "1 waiting").
- Jacaranda: used only for the "Tilly's pick" tag (tone `maybe`), Tilly's avatar and line, and the Maybe vote button.
- Push limits: booked promises a 7pm reminder and a 7:15 leave-now alert, within decision 11.
- Buzz from real counts: the headlines now add up from their sources; the chip and sheet labels still differ (minor 3).
- Scope: against main, only `design/prototype-v2/screens-ios.js` and the group's `.handover` and `.review` files changed. Fix 1 added one screen id, `buzz-place`.
- Kit guard (`check-kit.sh --list`): screens-ios.js hits no rule (rule 8 total is 0). The CSS injected from the screen file is not scanned (minor 8).
