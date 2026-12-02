# Hand-over: g3disc-rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5, effort high (fresh review session; did not write this code)
Branch: claude/g3disc-rev2-a1-gk3bdv
Report: .review/g3disc-r2.md

Result: fix needed. 0 blockers, 1 major, 12 minors, 7 low. Tests: pass.

What I did:
- Checked that round 2 was earned. `.handover/g3disc-fix1.md` has a test per finding, its check results, a self-check and known limits. The checks are summaries, not raw output (low, finding 20).
- Diffed `oracle/g3disc` (cc74b25) against `main` (3b27c12). Only `screens-discover.js` and `styles-discover.css` changed, plus the group's hand-over and review files.
- Shot all 14 screens and 24 state screens, light and dark, with `shoot.py`. With Playwright I also took a shot of every long screen at full scroll, in both themes. I looked at every shot.
- Ran Playwright over the board and all 38 discover ids in both themes:
  - board: 228 frames;
  - no page error, console error or failed local resource;
  - only type under 12px is the kit map labels.
- Measured tap targets under 40px with no hit-area expansion.
- `check-kit.sh --list | grep -c discover` = 0. Read the code for drift the guard misses.

Main points:
- The 5 round 1 majors are fixed, and every blocker and major in audit 02 is still fixed.
- New major: allergies promises that Peanuts "Severe" hides places that can't confirm. The filters sheet shows "Hide places that can't confirm" switched off. Filters scores 8.5 for that; every other screen scores 9.
- Minors:
  - report links are not wired to the existing `report` screen;
  - text links under 44pt;
  - Curries and Drinks chips on menu have no sections;
  - facts that still disagree between screens (travel time, going count, filter count);
  - state copy and kit drift carried over from round 1.

KIT REQUEST (from this review, for the Mac): plain glass buttons when the nav collapses on a light bar; `.chip.react.on b` count colour; sticky menu category bar; `.main.has-dock` padding; kit options that remove the 15 `.replace()` hacks (chips wrap with no padding, skeleton thumb 72, seg in a group row, behind-sheet frame).

Not done: no fixes (report only). Shots not committed: `design/prototype-v2/shots/` restored with `git checkout` after shooting.

## Founder said

(nothing in this session)
