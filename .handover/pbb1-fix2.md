Status: blocked
Blocked on: paused by Nilay until 22 Dec (Tue 22 Dec 18:00), per an orchestrator message to this session. The writing work below was already done and pushed before the message arrived; nothing more was started.
Model and effort I ran as: sonnet, medium
What I did: Set the proposed Free caps in Plus's unit (40 turns and 30 live searches a month, below Plus's 200 and 60), all [assumed]; #18 stands until Nilay picks.
Added "Cost of the heaviest Free user" to 4.2 with arithmetic; made summary, option table, section 8 row agree.
Files changed: docs/business/08-business-model.md, .handover/pbb1-fix2.md
Wiring files touched: none

Tests run and result:
- git grep (messages a day|live search|turns a month|a month \(|Tilly:|20 messages|20 Tilly): pass. Hits read. Line 314 (Free, option B): "40 turns and 30 live searches a month". Line 315 (Plus): "200 turns and 60 live searches a month". Line 337 (safe default, unchanged): "Free limits stay as file 06 and DECISIONS #18 set them (Tilly 40 turns a month as a soft cap; 5 live searches a day) until Nilay picks an option." No "20 messages" or "20 Tilly" remains.
- git diff --name-only origin/oracle/pbb1...HEAD: run after committing the doc; only the doc and the hand-over (see final check below).

Self-check against the brief:
- Free turns below Plus's 200: line 314 "40 turns" vs line 315 "200 turns". True.
- Free live searches below Plus's 60: line 314 "30 live searches a month" vs line 315 "60". True. Options C and D say "As B".
- 4.2 states heaviest Free cost: new paragraph "Cost of the heaviest Free user": 30 x KES 1.93 + 40 x 0.06 = about KES 60 (proposed); 150 x 1.93 + 2.4 = about KES 290 (safe default).
- Safe default line 337 unchanged, keeps file 06 and #18.
- Grep for "20 messages" / "20 Tilly": no hits. Summary line 19 now says "a limit that stays below Plus's".
- New figures are marked [assumed]. Section 8 row for file 06 updated.
- Modelled totals: none depend on the changed figures. The KES 9.6 / 13.3 planning figure is an average built from 3 live asks a month per user, not from Free caps, so nothing was recomputed.

Known limits: KES 1.93 per live search is derived from the doc's KES 116 for 60 asks; the 30-a-month cap is my choice, [assumed], for Nilay to change.
What is left or risky: At the safe default the heaviest Free user (about KES 290 a month) costs more than Plus's KES 269 net and Free's 150 live searches a month exceeds Plus's 60. This is file 06 and #18 as they stand; the doc now says so and the proposed cap fixes it, but only if Nilay picks B, C or D. Round 2's minors and low are not touched: reminders past 15 people, "bigger groups" in section 2, the link-sharing duty.

## Founder said
nothing
