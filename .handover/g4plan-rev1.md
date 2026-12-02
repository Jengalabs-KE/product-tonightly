# Hand-over: g4plan rev1 (review round 1)

Status: finished
Model and effort I ran as: Opus, high
Branch: claude/g4plan-rev1-a1-jlid67 (from oracle/g4plan at d004ba9)

## Result

Verdict: fix needed. 17 findings: 0 blockers, 6 majors, 8 minors, 3 lows. Tests: pass. The full report is `.review/g4plan-r1.md`.

The majors:

1. **Can't is the wrong kind.** Spec 04 and 11 #27 mean "I can't go there": one per person, on a place. It removes that place, and the organiser sees a count. The build made it "I can't make it" for the whole plan, with attendance reasons (vote-list, vote-cant).
2. **deciding scores 7.5.** Light mode is flat white, half the screen is empty, the side cards nearly touch the screen edges, and the tie-rule footnote is still there.
3. **availability scores 8.** Tilly's line is cut by the dock, the card hugs the nav, and only 4 of the 5 people are drawn.
4. **re-plan scores 8.5.** There is no headline, and a dead band sits above the dock.
5. **suggest scores 8.5.** The order fights the copy ("crew's picks come first"), and the crew's picks are below the fold.
6. **crews scores 8.5.** The shelf type is inverted ("4 visits" renders at 17px), the rows are dead, and the crew has no action.

At 9 or above: invite, private-needs, booking-tracker and plan-chat. The audit's blocker (Maybe shown by name) is fixed. Every other audit major is fixed except the Can't model (1) and the deciding footnote (2).

## Checks run

- shoot.py on all 32 plan screen ids: 64 shots, all rendered. I looked at every shot, light and dark. Shots are not committed.
- Board loaded in headless Chromium: 224 frames, no script errors.
- Every link target in screens-plan.js exists.
- check-kit.sh: 0 hits for the G4 files.
- The diff touches only the group's 2 files and its hand-over.

## Round earned (decision 144 (6))

- The builder pasted its checks and wrote a self-check with known limits.
- I could not find the design brief, with its "Done when", in the repo. Logged as minor 14 rather than a major, because the self-check reads as if a brief existed.

## Founder said

(nothing in this session)
