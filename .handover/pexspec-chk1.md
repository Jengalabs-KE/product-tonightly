# Hand-over: pexspec, check 1 (of fix1)

Status: finished
Model and effort: opus, high
Branch: claude/pexspec-chk1-a1-sdydqo (started from oracle/pexspec at 62644ef0)
Report: `.review/pexspec-c1.md`

## Result

- Points 1 to 4 are each stated in the spec (lines 52, 9 and 114, 75, 79). Fixed: 4.
- Only the spec and `.handover/pexspec-fix1.md` changed, and every hunk serves points 1 to 4.
- Still open: 2 majors left by fix1.
  - Worked Ask 7 (line 731) still asks for rooftop bars as `kinds: [place]`, `categories: [rooftop_bar]`.
  - No rule says whether a bar shows as its place, as its thing to do, or as both, so the same bar can appear twice.
- Three minors and one low: the Tonight order puts restaurants above bars; "not stated" price is not handled by the free filter or the budget cap; the OpenStreetMap tag list has no bar or pub; the kinds sentence leaves out the Nightlife group.
- Tests: pass (diff stat and the required grep are clean; the wider greps are pasted in the report).

## Founder said

Nothing.
