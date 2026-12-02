Round: 1
Findings: 17
Blockers: 0
Majors: 6
1. [major] vote-list, vote-cant (screens-plan.js:201, 229-241) The Can't here is the wrong kind of Can't. Spec 04 (line 71, step 5 lines 129-132) and 11 #27 define Can't as "I can't go there": one per person per plan, on a place. It removes that place, and the organiser sees a count per place. The build makes it "I can't make it" for the whole plan, with attendance reasons ("Work runs late"), and it returns to plan-home. In a real case a member who can't go to Kiko's Kitchen cannot remove it. The reasons also mix attendance with place ("Over my budget", "Too far"). And the row is offered to Amani, who is the organiser. Fix: put a quiet "Can't go here" action on each vote card (or one row that asks which place). Open a sheet titled "Can't go to Kiko's Kitchen?" with place reasons. Copy: "Removes it for everyone. The organiser sees a count, never who or why." Never take the list below 2 places. Show "1 can't" as a count on that card's voter line. While fixing the sheet: drop the colon in "Send: I can't make it" ("Can't go here"); use a lighter textarea fill, or a one-line field; close the empty gap above the dock.
2. [major] deciding (screens-plan.js:248-259, styles-plan.css:53-66) Scores 7.5. In light mode the ambient photo is gone, so the screen is flat white. The bottom 45% of the screen is empty in both themes. The fanned side cards sit 4 to 12px from the screen edges, well inside the 16 gutter. The tie rule is still a 12px footnote next to a spinner at the emotional peak (the audit said to drop it and give the "why" on It's on). Fix: narrow the fan (±104 and 6°) so every card clears the gutter. Give light mode the same soft ambient as dark. Drop the rule footnote and keep one line: "Checking a table for 5…" sits under the cards after the lift. Move the stage down, or make the cards bigger (140×196), so the composition fills the screen and sits a little above centre.
3. [major] availability (screens-plan.js:77-96) Scores 8. Tilly's line, the screen's key insight, is cut mid-line by the dock fade in both shots, so it looks broken. The header card touches the nav bar with no gap. The strip shows 3 faces plus "+1 Waiting" under "3 of 5 answered", so 1 of the 5 people is missing (you). The audit asked for "You" in the strip. Fix: move the Tilly line above "Can you make it?" (under the card), or into the card under the strip. Add space-4 above the card. Show a dashed "You" ring next to "+1 Waiting", so 5 faces match "of 5".
4. [major] re-plan (screens-plan.js:320-334) Scores 8.5. There is no headline. The news ("8:00 is fully booked") is a grey bubble and a body-size Tilly line, and the first row hugs the nav bar. A large dead band sits between the choices and the dock. Fix: open with a t2 headline, "8:00 is full. 9:00 is free.", with the venue's reply as a quoted bubble under it. Keep one Tilly line. Let the three choices sit with a space-6 rhythm so the page reads top to bottom with no empty band.
5. [major] suggest (screens-plan.js:125-150) Scores 8.5. The copy contradicts the layout: "Your crew's picks come first", yet Tilly's picks are the first and largest section, and "Already in the plan" (Saffron, Kiko) is below the dock at first view. The one suggestion you get is spent on a place Tilly adds anyway. The screen's own instruction ("You can suggest 1 place", 17 semibold) is weaker than the section title "Tilly's picks". Fix: order the page as search, "Already in the plan" (2 compact rows), then "Or take one of Tilly's picks". Make "Suggest 1 place" the t2 title. Copy: "Your 1 suggestion. Tilly adds up to 2 more that fit everyone."
6. [major] crews (screens-plan.js:343-366) Scores 8.5. The Favourites shelf passes plain text as `sub` to `pcard`, so "4 visits" renders at body 17, larger than the place meta ("Rooftop grill"). The hierarchy is inverted. Past plans rows, Other crews rows and "See all" show chevrons but go nowhere, so they are dead ends. The crew header (faces, name, meta, stats) has no crew action; the only "+" is the generic nav one. Fix: pass `<span class="fn mu">4 visits</span>` (kit `.pc-sub` expects a `.fn` or `.cp` span). Give past plans `go:'booked'` or a plan recap, other crews `go:'crews'`, and See all `go:'saves'` or similar. Add a tinted sm "Plan with this crew" button (go `new-plan`) under the crew meta.
7. [minor] invite (screens-plan.js:56-60) The last face's remove badge (Achieng) sits about 2px from the screen edge. The strip has no end padding: 5×60 + 4×16 fills the 361 width exactly. "8 people · last plan 28 Nov" wraps and leaves "Nov" alone on the second line. Fix: add right padding to `.pl-faces` (or 4 visible faces plus a peek). Shorten the sub to "8 people · 28 Nov".
8. [minor] vote-list-error (screens-plan.js:224) The body says "You are seeing votes from 6:12pm", but the screen shows no votes at all. It also has two retry controls (the offline bar's Retry and Try again). Fix: render the stale vote cards (dimmed, "As of 6:12pm") under the offline bar and drop the full errorState. Or change the copy to "Votes didn't load. Your 3 taps are saved."
9. [minor] suggest-error (screens-plan.js:170) The copy contradicts itself: "Search still works" and "saves when you are back online" in the same breath. Fix: if offline, "You're offline. Your suggestion saves and sends when you reconnect." If only Tilly failed, "Tilly's picks didn't load. Search still works."
10. [minor] plan-chat vs availability (screens-plan.js:5-9, 77, 405-411) The story clashes in time. Both screens are set at Thursday 6:42pm. Availability (step Time) shows Wanjiru unanswered and "3 of 5 answered". In chat at 6:40pm Wanjiru "is in", the vote has 3 In, and a separate time poll already has 5 votes (3 for 8:00, 2 for 8:30). Two tools settle the time with different numbers. Fix: set the chat after the time step closes (Thursday evening, time set to 8:00, as the "8 it is" bubble says). Make Kamau's poll about something else, or drop it in favour of the availability result: "Time set: 8:00pm · 4 of 5 can".
11. [minor] vote-list (screens-plan.js:186) "Nudge" gives no hint of what it sends or how often. Decision 11 caps Plan updates at 3 a day. Fix: after a tap, "Nudged 1 person. They get one reminder." Disable it ("Nudged at 6:40pm") until the next window.
12. [minor] styles-plan.css:55, :99 `.pl-c .ov` and `.pl-msg .bub-in` restyle kit classes inside scoped selectors. KIT.md rule 2 says local stylesheets never restyle a kit class, and the guard does not catch scoped rules. Fix: wrap with own classes (`.pl-c-cap`, `.pl-bub`) or add the variants to the KIT REQUEST.
13. [minor] all error states (kit errorState in invite-error, suggest-error, vote-list-error, crews-error; plan-chat-error "Tap to retry") "Try again" and the retry links have no target, so a tap does nothing. Fix: point each retry at the main screen it reloads (`go:'invite'`, `'suggest'`, `'vote-list'`, `'crews'`, `'plan-chat'`). The kit helper takes no go, so pass an action or ask for a `retryGo` option (KIT REQUEST).
14. [minor] round earned (decision 144 (6)) The design part's brief, with its "Done when" list, is not in the repo (not in `briefs/`, `design/audit/2026-12-02-premium/GROUPS.md` has no Done-when). So this reviewer could not check that each edge case had a test. The builder's hand-over does have the check output and a self-check with known limits. Fix: commit the part briefs next to GROUPS.md (or quote the Done-when in the hand-over).
15. [low] screens-plan.js:424 plan-chat-loading sets an inline `style="width:62%"` on the skeleton bubbles. The guard misses it, but it is the inline-size pattern the push removes. Fix: use classes such as `.pl-w60`, `.pl-w48` and `.pl-w70` (two already exist).
16. [low] screens-plan.js:86-87 The "Any time in my window" card is a hand-built `kitCard` with `check()` next to two kit `choice()` cards. The selected card's icon tile loses its tile in the tint, unlike re-plan's. Fix: add a `choice({…, below})` slot to the KIT REQUEST so the slider sits inside a real choice.
17. [low] screens-plan.js:394 The chat composer offers a "Running late" chip on Thursday, a day before the plan. Fix: show "Running late" only on the night (G5's night screens), and use "Share place" or "Photo" here.

## Scores (light and dark looked at for every shot)

| Screen | Score | Why |
| --- | --- | --- |
| invite | 9 | Calm rhythm (faces, search, three grouped lists), one filled button, 44pt badges; only the edge crowding and a wrapped sub (7) |
| availability | 8 | Good cards and slider, but Tilly's line is cut by the dock, the card hugs the nav, and 4 faces sit under "of 5" (3) |
| private-needs | 9 | Quiet, honest sheet: lock callout, budget segment, inline chips, neutral rows, one filled button |
| suggest | 8.5 | Clean cards, but the order fights the copy, the crew's picks are below the fold, and the instruction is weaker than the section title (5) |
| vote-list | 8.5 | Privacy right, 44pt vote buttons, tally, two cards above the dock; held back by the wrong Can't (1) |
| deciding | 7.5 | No spoiler and no confetti now, but flat white in light, half the screen empty, cards at the edges, legal footnote at the peak (2) |
| booking-tracker | 9 | Honest "Book" step, readable timeline, the crew line, two calm fallbacks |
| re-plan | 8.5 | Right choices and the button names the choice, but no headline, weak first read, dead band above the dock (4) |
| crews | 8.5 | Good split into header, shelf and lists, but the shelf type is inverted, the rows are dead and the crew has no action (6) |
| plan-chat | 9 | Reads like Messages: kit composer and chips, grey system lines, counts-only poll; story timing is off (10) |
| vote-cant (new) | 8 | Clear privacy callout, but the wrong concept, a heavy textarea and "Send:" copy (1) |
| 21 state screens | 8.5–9 | Real copy and kit empty, loading and error parts in both themes; vote-list-error and suggest-error copy contradict (8, 9); retry does nothing (13) |

## Audit 03 (plan part): blockers and majors

| Audit finding | Now |
| --- | --- |
| Blocker: vote-list names Maybe | Fixed. In by name only, Maybe and Pass as counts, header shows counts and a bar |
| invite: 18px remove x | Fixed (22 badge, 44 hit) |
| invite: five kinds of row | Fixed (faces, search, three `grp`s) |
| availability: counts don't agree | Mostly fixed. "3 of 5" and "2 so far" agree, but only 4 of the 5 people are drawn (3) |
| availability: whose phone | Fixed (Wanjiru's phone, "Amani asked", no step bar) |
| availability: two step bars | Fixed (kit `stepBar` everywhere) |
| suggest: 3 per person | Fixed (1) |
| suggest: 12 signals on a card | Fixed |
| suggest: two ways to add | Fixed (selectable cards, the dock names the card) |
| vote-list: no Can't with a private reason | Not fixed as specced. A Can't exists, but it is a plan-level "can't make it", not spec 04's per-place Can't (1) |
| vote-list: 40px pills, card 2 under the dock | Fixed |
| deciding: confetti and loops | Fixed (one 1.6s run, reduced motion off) |
| deciding: winner spoiled | Fixed |
| deciding: wrong rule and time | Rule corrected; the footnote stays against the audit's fix (2) |
| deciding: floating faces | Fixed (removed) |
| booking-tracker: Booked shown as current | Fixed ("Book" is now) |
| crews: one card holds the page | Fixed (split), with new issues (6) |
| plan-chat: 30px Vote and chips | Fixed (`btn sm`, `chip sm`) |
| plan-chat: custom header, pin, composer | Composer is the kit's; header and pin are still local glass, listed as KIT REQUEST |
| Across: targets, under-12 type, Jacaranda, loops, inline styles | Fixed. `check-kit.sh --list` shows 0 hits for screens-plan.js and styles-plan.css on all 8 rules |

## Checks run

- `python3 design/prototype-v2/shoot.py` with all 32 plan screen ids (the 10 main ones, vote-cant and 21 states): 64 shots, all rendered. I looked at every shot, light and dark. Shots are not committed.
- Board: index.html loaded headless in Playwright Chromium. 224 frames (112 screens × 2), no page or console script errors, no failed network loads.
- Links: every `go`, `back` and `data-go` target in screens-plan.js exists as a screen id (112 ids across screens-*.js). None missing.
- `bash design/prototype-v2/check-kit.sh --list`: 0 hits for the G4 files on all 8 rules.
- Scope: `git diff --stat origin/main...origin/oracle/g4plan` lists only .handover/g4plan-design.md, screens-plan.js and styles-plan.css.
- Product rules: only In by name on every shared screen (vote-list, chat, deciding, booking). Jacaranda only on Tilly and Maybe. No fake buzz. Touch targets 44 and type at 12 or above in the shots and the CSS.

Tests: pass
Verdict: fix needed
