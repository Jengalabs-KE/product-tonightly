# pp5 review, round 2

Round 1's major (the "ceiling" left out items it named): **fixed.**

Recomputed from the table rows (not from the review's figures):
- Held at launch: calls 1,175 + AI calls 347 + Expo Starter 2,451 + deposits 300 to 600 = 4,273 to 4,573.
- Held busier: 23,494 + 6,940 + 2,451 + deposits 6,000 to 12,000 = 38,885 to 44,885.
- Ceiling: 4,344 + 4,273 = 8,617 and 5,376 + 4,573 = 9,949 (launch); 8,442 + 38,885 = 47,327 and 9,474 + 44,885 = 54,359 (busier). The stated ranges are the widest envelope (lowest base with lowest add, highest base with highest add). That is fine for a ceiling.
- Every item the "Held for later" sentence names (calls, AI calls, deposit build, paid Android build) has one line in the sum. Nothing is counted twice. Own-Till deposits (110 / 2,200) are shown outside the sum, as stated.
- Deposit check: 20 and 400 deposits of KES 1,000 at 1.5% to 3% gives 300 to 600 and 6,000 to 12,000. Flutterwave 2.9% falls inside. Correct.
- Summary (line 32), section 4 table, the Check line and rows 2, 5, 6, 9 agree. No old figure is left in `plan/`.
- The fix changed no price, no recommendation and no total that is not held. Only the note and the fix hand-over changed.
- Rules: plain English, no personal data, no secrets, no `main` change.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] plan/22-p5-paid-items.md:32 and :118: the note says refund payouts are the only extra left out of the ceiling. Row 2B's Africa's Talking number rental is also priced "quote only" (row 2 blocks column) and is not in the 1,175 / 23,494 calls figure. So the "ceiling" is a ceiling only if the number rental is free. Say so in one line next to the refund-payouts sentence, or put the number as `[assumed]`. On the word "ceiling": with this gap named, it is honest enough for a plan note (the two unpriced items are small next to the 47,327 to 54,359 figure); without it, a reader could take it as complete.

Tests run:
- `python3 -c "..."` held and ceiling at both volumes. Output: `[4273, 4573] [38885, 44885]` and `[8617, 8917] [9649, 9949] [47327, 53327] [48359, 54359]`. The envelope ends 8,617 / 9,949 / 47,327 / 54,359 match the note.
- Per-line checks: `1174 23490 347 6940 300.0 12000.0`. The calls lines are within 4 shillings of the note's 1,175 / 23,494 (the note rounds the per-minute price unrounded; the note's own check lines add up).
- `grep -rnE "1,632|32,634|41,076|42,108|5,976|7,008" plan` printed nothing.
- `git diff --name-only ab6b648...830e8af` printed `.handover/pp5-fix1.md` and `plan/22-p5-paid-items.md` only.

Tests: pass
Verdict: minors only
