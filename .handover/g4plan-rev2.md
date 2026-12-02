# Hand-over: g4plan rev2 (review round 2)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/g4plan-rev2-a1-yxy14w (from oracle/g4plan at 123951b)

## Result

Verdict: fix needed. 19 findings: 0 blockers, 2 majors, 12 minors and 5 lows. Tests: pass. The full report is `.review/g4plan-r2.md`.

The majors:

1. **Can't still gives the wrong result.** It is now per place, as spec 04 asks. But Kiko's Kitchen shows "1 can't" and stays in the vote, with live buttons, so it can still win. The sheet says "Removes it for everyone" and also 'Shows as "1 can't" on this place'. With 3 places and a floor of 2, spec 04 removes it. This matters for safety: the default reason is allergy, and Kiko has no allergen info. The vote-cant sheet scores 8.5 (lock tone on a removal, an empty band, two insets).
2. **deciding scores 8.5.** Dark is good now. Light is a flat grey wash (#C1C0C0) from a group-stylesheet override of the kit's ambient. "Counting 4 votes" measures 2.9:1 on it, and the bottom 30% is still empty.

Fixed from round 1: availability, re-plan, suggest and crews (all now 9). At 9: invite, availability, private-needs, suggest, vote-list (as a design), booking-tracker, re-plan, crews and plan-chat.

Minors 3 to 14 and lows 15 to 19 go to OPEN-ITEMS.md if the next round is clean. Eight of them are round 1 minors that are still open (10 to 17).

## Checks run

- shoot.py on all 32 plan screen ids: 64 shots, all rendered. I looked at every shot, light and dark, plus scrolled shots of the 6 long screens. Shots are not committed.
- Board in headless Chromium: 224 frames, 0 script errors.
- Every link target in screens-plan.js exists (112 screen ids).
- check-kit.sh: 0 hits for the G4 files.
- The diff touches only the group's 2 files, plus the hand-overs and the round 1 report.
- Round earned: the fix part quotes its Done-when, pastes its checks and gives a self-check with known limits.

## KIT REQUEST (seen while reviewing, for the kit owner)

- A light `ambient` variant that tints only behind a stage (deciding, major 2).
- `.card.sel` ring drawn above flush media (suggest, minor 3).
- Glass on `.scrolled .nav` for non-collapsing navs (minor 4).

## Founder said

(nothing in this session)
