Round: 3
Findings: 7
Blockers: 0
Majors: 2
1. [major] design/prototype-v2/screens-plan.js:189, :208, :236-250 The fix removes Kiko's Kitchen from the vote, but the remaining "Can't go here" buttons still open the Kiko sheet. On Amani's vote list, Saffron Yard and Lantern House each offer "Can't go here" (go 'vote-cant'). That sheet is titled "Can't go to Kiko's Kitchen?", says "This place is removed", and its dock says "Kiko's Kitchen leaves the list". Kiko is already gone, and the list is now at the 2-place floor. Spec 04 step 5 (Floor row) says that past the floor a Can't becomes a note to the organiser and removes nothing. So in normal use, a member who can't go to Lantern House taps Can't, sees the wrong place named, and is told a place will leave the list when none can. Before fix2 the only Can't button was on Kiko's card, so this broke in the fix. Fix: tell the vote-cant story from a 3-place list (keep Kiko as a live card on a vote-list variant, or open vote-cant from a vote-list state before the Can't). Or, on the current 2-place list, open a floor version of the sheet: "Can't go to Lantern House?", callout "The list is at 2 places, so this stays on. Amani gets a private note: 1 person can't." Add a test that every Can't button opens a sheet naming its own place.
2. [major] design/prototype-v2/screens-plan.js:263 The deciding screen still shuffles Kiko's Kitchen as one of three contenders, straight after vote-list showed it removed ("Lock Saffron Yard now" opens deciding). This is the result round 2 major 1 flagged, "the removed place can still win", moved one screen on in the main path. A builder copying this screen would count removed places in the draw. A member with a severe nut allergy, whose Can't removed Kiko, sees it in the final draw. Fix: deciding draws only the places still in the vote. Show 2 cards (Lantern House and Saffron Yard, a ±60 fan), or show Kiko dimmed and set aside with "Removed". Add a check to tests/prototype/g4plan-fix2.sh that the deciding stage lists no place that vote-list shows as removed.
3. [minor] design/prototype-v2/screens-plan.js:208 When vote-list is scrolled to the end, the Kiko "Removed" row runs into the dock fade. Its bottom edge is lost and there is no clear space above the Lock button (scrolled shot, light and dark). The builder named this as a known limit but did not look at a scrolled shot. Fix: give `.main` bottom padding equal to the dock height plus space-4 on this screen, or use the kit's dock spacer.
4. [minor] design/prototype-v2/screens-plan.js:193 "Keep it" goes straight back to vote-list with no confirm and no consequence. Spec 04's Override row says the decided card then reads "Amani kept this place although 1 person said they can't", and that a place that breaks a profile limit can never be kept. In this story the default reason is "Allergy or diet", and a member has a severe nut allergy. Fix: open a small confirm ("Keep Kiko's Kitchen? Your crew sees that you kept it although 1 person can't."). Hide "Keep it" when the place breaks a profile limit, and show "Can't keep: it breaks a diet limit" instead.
5. [low] design/prototype-v2/screens-plan.js:239 The callout title "This place is removed" is in the past tense, but it shows before the person confirms, and the sheet title still asks a question. Fix: "It leaves the list", or "Removes it for everyone".
6. [low] design/prototype-v2/screens-plan.js:37-40, :180, :188 The `cant` count path in plVoteCard and plVoters is now dead code, because no card passes `cant`. Fix: drop it, or use it for the floor case in finding 1 ("1 can't" on a card that stays on).
7. [low] .handover/g4plan-fix2.md:2 The fix part ran as sonnet, medium again, against round 2 #19 and repo CLAUDE.md rule 4 (Opus for design). Both majors above are design-logic misses. Fix: run the fix part as opus, high.
Tests: pass   (bash tests/prototype/g4plan-fix2.sh: 8 pass; check-kit.sh --list: 0 hits for screens-plan.js and styles-plan.css; Playwright Chromium rendered all 32 plan screen ids in light and dark, 64 shots plus scrolled shots, 0 page errors; all 20 go/back/data-go/plRetry targets in screens-plan.js are among the 112 screen ids. The full repo suite was not run: the change is prototype-only and touches no package.)
Verdict: fix needed

## Round earned (decision 144 (6))

Yes. The fix2 hand-over has a finding → change → test table. It gives the results of its test script (8 FAIL before, 8 pass after), the kit guard, shoot.py and the board, plus a self-check with known limits. It summarises the results and does not paste the raw output, which is enough for a prototype part.

## Round 2 majors: fixed or not

| Round 2 major | Now |
| --- | --- |
| 1 Can't result contradicts itself (Kiko stays voteable) | Fixed on vote-list: Kiko is a dimmed "Removed · 1 can't" row with Keep it, and the sheet copy, tone, inset and band are fixed. But the fix broke two neighbours: the other Can't buttons open the Kiko sheet (new major 1), and deciding still draws Kiko (new major 2) |
| 2 deciding light is a grey wash, 2.9:1 text | Fixed. Light keeps the kit's paper, with a soft glow behind the stage only. The `.ambient` override is gone. "Counting 4 votes" uses `.t-2` and reads clearly in both themes. The bottom band is smaller but still airy (accepted as a known limit) |

## Scores (I looked at every shot, light and dark)

| Screen | Score | Why |
| --- | --- | --- |
| vote-list | 8.5 | The removed row is calm and clear, but both remaining Can't buttons open the wrong place's sheet (1). The last row meets the dock (3) |
| vote-cant | 9 as a design | The warning tone, one inset and a sheet that fits its content all work. The copy is right only for a 3-place list (1, 5) |
| deciding | 8.5 | Light is clean paper now, and the text passes. It still draws a removed place (2) |
| other 29 plan screens | 9 | Unchanged since round 2, and re-shot with no regressions |

## Earlier minors still open

Round 2 minors 3 to 19 were not fixed, as the fix brief allowed. They go to OPEN-ITEMS.md and are not repeated here.
