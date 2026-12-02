Round: 1
Findings: 19
Blockers: 0
Majors: 6
1. [major] guest (screens-ios.js:521) The two option photos render at 0×0. `ph(p, {w:72, h:72, cls:'thumb lg'})` inside `kitCard` collapses, so each card shows a blank 12px indent and the meta lines ("Indian grill · KSh 2,400", "3 in") start left of the title. This is the screen every WhatsApp friend lands on, and it looks broken. Measured in the DOM: `.pho.thumb.lg` at 0×0 on both cards; no other core or state screen has a zero-size photo. Fix: use a size the kit draws (`li({img, imgLg:true})` rows in a `grp`, or `ph` with an explicit `style:'width:72px;height:72px'` as exploreRow does), then re-shoot guest in light and dark.
2. [major] buzz (screens-ios.js:185-191, 224) Buzz isn't drawn from real counts. The headline says "150+ mentions", but the sources listed under it add up to 92 (41 posts + 38 saves + 6 Takes + 1 article + 6 posters). The sheet is also hard-wired to Kanzi Rooftop, so tapping Saffron Yard's "90+ mentions" on place opens Kanzi's 150+ breakdown. That breaks the "buzz from real counts only" rule in normal use. Fix: make the headline the sum of the rows, or add the missing source; pass the place into the sheet, or give place its own buzz content.
3. [major] tonight (screens-ios.js:88-124, 135) Scores 8.5. The second and third lines on the feed cards still truncate in three shelves: "Mercato Verde · 7:30pm · …", "Tickets on Mookh…" on Trending (the audit asked to drop one of those two lines) and "Opened Fri · hours not co…". The Laugh Lab card says "Free" twice ("… · Free" then "Free, no booking"). The hero shows 4 faces plus "+1" next to "4 in", so it reads as 5 people in (`more: s.waiting`). Fix: cut the meta lines so they fit 156px, drop the Trending source line or the meta line, remove the second "Free", and show waiting as `ringCount` or in the text only.
4. [major] plans (screens-ios.js:269, 276, 279) Scores 8.5. The Sunday brunch subtitle wraps to two lines ("… · Sun / 11am"), though the hand-over claims one-line rows. The live card puts "+1" in the face stack and also says "1 waiting", the same ambiguity as tonight. "Your crews" sits under the Plans segment while a Crews segment sits right above it. Fix: shorten the row to "Booked · Thornhill · Sun 11am"; take the +1 out of the stack; drop the crews section from the Plans segment or rename the segment.
5. [major] huddle (screens-ios.js:368) Scores 8.5. The card tags Lantern House as "Tilly's pick" with "Halal grill fits everyone". In FRIDAY, and on It's on and Booking, Saffron Yard is the pick that "fits all 5 diets". Two places that both "fit everyone" with Tilly backing the loser breaks the one-storyline rule (audit cross-screen major 3). The bottom third of the screen is empty below the hint line. Fix: move "Tilly's pick" to the Saffron Yard card (or show Saffron first) and make Lantern's reason something only it has; tighten the vertical rhythm.
6. [major] activity (screens-ios.js:476-481) Scores 8.5. The data contradicts itself. "Kamau invited you · Sunday brunch" asks for "I'm in", but the same list says "Booked: Thornhill Gardens · Sunday brunch · table for 6", and Plans shows Sunday brunch as booked. "New time: 8:30pm · reply by 5pm" is shown at 6:42pm, when the deadline has passed. Fix: make the invite a different plan, or drop it; change the deadline to a future time ("reply by 9pm").
7. [minor] explore (screens-ios.js:202, 213) With "Open now" selected at 6:42pm, Kanzi reads "Opens 5pm", a past opening time. The "Live" pin uses the Afro House Sundowner photo, which is a Saturday event. Fix: use "Open till 1am"; give the pin a photo of something that is on tonight.
8. [minor] explore-up (screens-ios.js:170-174) "Rising this week in Westlands" lists Kanzi Rooftop and Salsa Social, which are in Kilimani. Saffron Yard (Westlands, "90+ mentions" on place) is missing, while Ember & Ash at 90+ is ranked 3rd. Fix: "Rising this week near you", and add Saffron or lower its count.
9. [minor] buzz (dark) The source list has no container in dark mode: the group is the same colour as the sheet. Fix: `.sheet.grouped`, or put the group on `--card-raised`, as explore-up does.
10. [minor] place:224, activity:491 Two hand-made tap targets are under 44pt: the "90+ mentions" buzz chip (24px high) and the "Change" link in the push-limit footnote (16px high). Fix: wrap them in a kit control with a hit area, or a `menuBtn`/`btn plain sm`.
11. [minor] screens-ios.js:12-61 The local CSS is a template string injected from the screen file, so `check-kit.sh` never sees it. "screens-ios.js is on no rule" is true only for that reason. It holds a px radius (`.io-behind` 44px) and px glyph sizes (`.io-done` 28, `.io-wa .ts i` 14, `.io-stamp*` 18 and 14). Fix: move it into a `styles-ios.css` the guard scans, and use radius and icon tokens.
12. [minor] screens-ios.js:147, 181, 261, 337, 519 `ph()` is called with two `cls` keys (`cls:''` … `cls:'io-top'`). The photo gets `io-top`, a row-alignment class. If the aim was the kit's top scrim under the glass buttons, that is `top:true`. Fix: remove the duplicate key, and use `top:true` where glass buttons sit on a photo (place, plan-home).
13. [minor] new-plan, plan-options (screens-ios.js:289-319) The sheet backdrop is still a black strip with no context (audit minor). plan-options and plan-share say "Step 2 of 3" and "Step 3 of 3", but new-plan shows no step. Fix: show the plan or home scaled behind, and add "Step 1 of 3" to new-plan or drop the counts.
14. [minor] plan-options Lantern House's subtitle wraps ("Wanjiru / loved it"). Fix: "KSh 1,800 · Wanjiru's pick", or drop the cuisine.
15. [minor] plan-home The deadline is said twice: "Picks close 6pm · 2h 18m · then the leading place wins" under the step bar, and "Or wait: at 6pm the leading place wins" under the dock. Fix: keep one.
16. [minor] booked (screens-ios.js:434, 440) Share appears twice: the glass button top right and the Share circle in the action row. An unexplained mark sits on the pass photo. Fix: drop one Share; drop the mark or label it.
17. [minor] square-up (screens-ios.js:454) Wanjiru's row puts the label "Gets back" in large bold type and the amount (KSh 11,680) in small grey. The hierarchy is the wrong way round. Fix: amount large, label small.
18. [minor] states: plan-home-empty (screens-ios.js:618) says "0 in · 4 waiting" for a crew of 5 where the organiser started the plan. explore-empty shows "Filters 4" next to "Clear 3 filters" (568). activity-empty and activity-loading still show a "Plans 3" count over "You're all caught up". On tonight-error in dark, the offline bar sits on the photo, and its text is hard to read there. Fix: make each pair of counts agree; put the offline bar on a solid surface.
19. [minor] process (decision 144 (6)) I could not find the design brief's "Done when" with a test per edge case: it is in neither `briefs/` nor `design/audit/2026-12-02-premium/GROUPS.md`, and the session brief isn't in the repo. The builder's hand-over does have the checks with their results and a self-check with known limits. The check output is summarised rather than pasted. Fix: the orchestrator confirms the brief had a "Done when". The next fix round pastes the guard and shoot output word for word.
Tests: pass   (shoot.py rendered all 19 screens plus the 5 scroll shots and the 18 state screens, light and dark; index.html board loaded with 0 page errors; every data-go target on the 37 core ids resolves)
Verdict: fix needed

## Scores

| Screen | Score | Why |
| --- | --- | --- |
| tonight | 8.5 | Calm hero with a strong scrim; the feed still truncates second lines in 3 shelves, says "Free" twice, and the "+1" face reads as a fifth person in |
| explore-up | 9 | Grouped sheet, ranked 72 thumbs, kit tags; the area label is wrong (minor) |
| buzz | 8 | Clean kit sheet, but the headline number doesn't add up from its sources and the sheet is hard-wired to one place; the list vanishes in dark |
| explore | 9 | Three readable rows, glass chips, clean map; "Opens 5pm" under Open now |
| place | 9 | One meta line, one ratings line, 3 actions, a plain Book; a strong page |
| plans | 8.5 | The seg works and the live card is readable; a two-line row, "+1" ambiguity and crews shown twice |
| new-plan | 9 | Kit chips, clear Tilly path; black backdrop strip |
| plan-options | 9 | Whole-row toggles, clear count in the button; one wrapped subtitle |
| plan-share | 9 | Convincing WhatsApp bubble and link card in both themes; the best growth screen so far |
| plan-home | 9 | Privacy-safe Who's in, one filled action, 3-step bar; the deadline is said twice |
| huddle | 8.5 | A good card and vote buttons, but "Tilly's pick" is on the wrong place for the storyline; empty lower third |
| its-on | 9 | Calm pass, "Everyone's in", one Tilly line, clear next step |
| booking | 9 | Notes row, the message inline, private diets explained |
| booked | 9 | Clear pass, code and cancel on the pass; Share twice |
| square-up | 9 | Money agrees with FRIDAY, seg works, the payback bar is clear; "Gets back" hierarchy inverted |
| activity | 8.5 | Neat one-line rows and 44pt buttons, but the invite contradicts the booked brunch, and a deadline in the past |
| me | 9 | Single-colour icons, labelled stamp progress |
| guest | 8 | Deadline and opt-out added, but both option photos render at 0×0, so the cards look broken and misaligned |
| guest-done | 9 | WhatsApp follow is the one main action; kit field with a clear privacy line |

## Audit 01 (core) blockers and majors: status

| Audit finding | Status |
| --- | --- |
| plans seg shows no selection (blocker) | Fixed |
| square-up seg shows no selection (blocker) | Fixed |
| Maybe, Can't and No reply shown by name (blocker) | Fixed on plan-home, its-on, booked, huddle and square-up. Only In is named; waiting is a count |
| tonight hero says the same thing 3 times (major) | Fixed |
| tonight hero text unreadable on photo (major) | Fixed (strong scrim); the light meta line still sits on bright cloth (known limit) |
| feed cards carry 3 to 4 grey lines (major) | Mostly fixed; truncation remains (finding 3) |
| explore rows with 5 lines (major) | Fixed |
| explore-up list has no container (major) | Fixed |
| place: 7 layers above the fold (major) | Fixed |
| place: duplicate Suggest, no Book button (major) | Fixed |
| plans: live card meta unreadable (major) | Fixed |
| plan-share preview vanishes in dark (major) | Fixed |
| plan-share isn't like WhatsApp (major) | Fixed |
| plan-home: five Cobalt targets (major) | Fixed |
| plan-home: 5-step tracker (major) | Fixed (3 steps) |
| booking: no notes, message hidden (major) | Fixed |
| square-up: cast and money disagree (major) | Fixed (reads FRIDAY.bill) |
| activity: heavy rows (major) | Fixed; new data contradictions (finding 6) |
| me: rainbow icon tiles (major) | Fixed |
| guest: no deadline, no opt-out (major) | Fixed; new photo bug (finding 1) |
| guest-done: no WhatsApp follow (major) | Fixed |

## Product rules

- Only In by name: holds on every shared screen I checked (plan-home, its-on, booked, huddle, plans, tonight, guest). Picks are named on plan-home ("you, Wanjiru, Kamau"), which decision 4 allows.
- Jacaranda: only on Tilly's avatar and line, the "Tilly's pick" tag and the Maybe vote button. It holds.
- Push limits: booked promises a 7pm reminder and a 7:15 leave-now alert on the night, inside decision 11. Activity's footnote says ideas and alerts at most 1 a day. It holds.
- Buzz from real counts: broken (finding 2).
- Scope: only `screens-ios.js` and `.handover/g1core-design.md` changed against main. `screens-web.js` reads `OPTS` and `placeBody` from this file, and the board loads with no script error.
