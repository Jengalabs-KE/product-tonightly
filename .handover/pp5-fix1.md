Status: finished
Model and effort I ran as: Sonnet, medium
What I did: In plan/22 section 4, added the Expo Starter line (2,451 both volumes) and priced deposits on the aggregator (300 to 600 / 6,000 to 12,000); redid Added, Ceiling and Check. Restated the rise and ceiling at both volumes in the summary. Noted own-Till figure (110 / 2,200) outside the sum, and that IntaSend refund payouts (KES 100 each) are not in the ceiling.
Files changed: plan/22-p5-paid-items.md, .handover/pp5-fix1.md
Wiring files touched: none
Tests run and result:
- python3 held sum: pass, printed `4273 4573 38885 44885`
- python3 ceiling: pass, printed `8617 9949 47327 54359`
- grep old figures (1,632|32,634|41,076|42,108|5,976|7,008): pass, printed nothing
- git diff --name-only origin/oracle/pp5...HEAD: before the note commit it showed only the hand-over; the note is committed next, so the final diff is the note and the hand-over.
Self-check against the brief:
- Held table has Expo Starter (2,451 both volumes) and deposits on the aggregator: done (section 4).
- Held total 4,273 to 4,573 launch, 38,885 to 44,885 busier, check line adds up: done.
- Ceiling 8,617 to 9,949 launch, 47,327 to 54,359 busier; summary and section 4 agree: done.
- No old held or ceiling figure left: grep prints nothing. No other place repeated them (rows 9 and 13 decision lines are fee ranges, not held totals).
- Only the note and hand-over changed: yes.
Known limits: Held total still carries the [assumed] mark, as the note's rules say. I did not change any price or recommendation. The review's 7 minors and 3 lows are out of scope.
What is left or risky: nothing. No change needed in plan/08, plan/19, DECISIONS.md or .review/.

## Founder said
nothing
