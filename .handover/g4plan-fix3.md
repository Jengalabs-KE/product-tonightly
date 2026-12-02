Status: finished
Model and effort I ran as: sonnet, medium (as the brief set; round 3 #7 asks for opus high, which the orchestrator controls)
What I did: Fixed both round 3 majors. Every "Can't go here" now opens a floor sheet naming its own place (the list is at 2 places, so nothing is removed). Deciding draws only the 2 places still in the vote. Also fixed minors 3, 4, 5, 6 on the lines I changed.
Files changed: design/prototype-v2/screens-plan.js, design/prototype-v2/styles-plan.css, tests/prototype/g4plan-fix2.sh (two asserts updated for the new copy), tests/prototype/g4plan-fix3.sh (new), .handover/g4plan-fix3.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 major: Can't sheets name Kiko | plCantSheet(behind, place); new screen vote-cant-saffron; vote-cant is now Lantern House. Callout "The list stays at 2 places", dock "<place> stays on the list. The organiser gets a count." | g4plan-fix3.sh: every cantTo maps to a sheet naming its own place; no Kiko in the sheet (7 of 8 fail before, 0 after) |
| 2 major: deciding draws Kiko | pl-stage.two, Lantern House and Saffron Yard, fan at ±64px, own keyframes | fix3: deciding lists no removed place; draws two cards |
| 3 minor: row meets dock | .pl-vote-end spacer (dock height + space-4) | fix3: spacer present |
| 4 minor: Keep it | Removed row has no Keep it; shows "Can't keep: it breaks a diet limit" (the reason is allergy) | fix3: no Keep it button |
| 5 low: past-tense callout | "The list stays at 2 places" | fix3: floor copy |
| 6 low: dead cant path | removed from plVoters and plVoteCard | fix3: no `cant &&` |
| 7 low: model | not mine to change; noted | none |

Tests run and result:
- bash tests/prototype/g4plan-fix3.sh: pass (8 pass). Before the fix: 7 FAIL.
- bash tests/prototype/g4plan-fix2.sh: pass (8 pass, two asserts updated)
- python3 shoot.py invite availability private-needs suggest vote-list deciding booking-tracker re-plan crews plan-chat: all rendered, light and dark; also shot vote-cant, vote-cant-saffron. I looked at deciding-light, vote-cant-saffron-dark, vote-list-light.
- bash check-kit.sh --list: 0 hits for screens-plan.js and styles-plan.css (the summary line "8 screen file redeclares a kit name 0" and drift lines are other files' and unchanged).
- Board via Playwright (the plain chromium --dump-dom prints 0 here): `fr 226 errs 0` = 2 x 113 screens (112 + the new vote-cant-saffron), no script error.
- No packages touched, so no turbo lint/typecheck/test applies.
Self-check against the brief:
- Each blocker and major has a fix and a test: table above.
- No file outside the list changed: git diff --stat shows only the files listed. shots/ restored, not committed.
- Hand-over pushed.
Known limits: The Can't removal story (a 3-place list where Can't removes a place) is no longer shown as a sheet; the vote-list still shows Kiko as the removed result. Did not shoot the scrolled vote-list. No confirm sheet for Keep it, as the button is now hidden for a diet-limit removal.
What is left or risky: Gallery/board screen count is now 113; anything quoting 112 (the board count) is stale.

## Founder said
nothing
