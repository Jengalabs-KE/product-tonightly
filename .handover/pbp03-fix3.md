Status: finished
Model and effort I ran as: sonnet, medium
What I did: In docs/product/22-habit-loop.md, a withdrawal or "no" now stops taste ranking from the next request (consent write sets the column false in the same transaction, or `ranking.feed` reads the latest consent). The 24 hours apply only to deleting the stored profile.
Gate test now gives each case a taste row with weights and adds a timed case ("one minute before the Thursday run"). Advocate question 8 now asks only about the deletion time.
Files changed: docs/product/22-habit-loop.md (lines 140, 141, 143, 637), .handover/pbp03-fix3.md
Wiring files touched: none
Tests run and result:
- grep "after those 24 hours": pass (no output)
- grep -i "next request": pass (line 141, the `ranking.feed` row; line 637)
- grep -i "one minute before": pass (line 143, timed gate case)
- grep -i "24 hours": pass; lines 134, 141, 606, 637 read, none allows use of a withdrawn taste (140 says "promised 24 hours" for deleting only; 430 is an unrelated metric)
- grep -i "taste row": pass (lines 140, 143)
- grep -c vendor names: pass (0)
- git diff --name-only origin/oracle/pbp03...HEAD: only the document and the hand-over
Self-check against the brief:
- ranking.feed row says "from the next request" and how: line 141. "after those 24 hours" gone.
- 24 hours only for deletion: lines 134 and 606 already said deletion; 140, 141, 637 fixed.
- Send soon after withdrawal is popular picks: line 141 and the timed case at line 143.
- Each gate case has a taste row with weights: line 143.
- Question 8 asks about deletion time (plus the existing popular-picks label question): line 637.
- Nothing else changed: findings 2 and 3 untouched.
Known limits: Line 134 and item 10 (line 606) left as is; they only describe the unbuilt 24-hour deletion, which agrees with the rule. Question 8 keeps the old "say they are popular picks" label question as a separate sentence.
What is left or risky: nothing

## Founder said
nothing
