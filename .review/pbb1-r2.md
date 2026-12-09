Round: 2
Findings: 4
Blockers: 0
Majors: 1
1. [major] docs/business/08-business-model.md:312-313 Free gets 20 Tilly messages a day (about 600 a month) while Plus is now capped at 200 turns and 60 live searches a month (about 6 and 2 a day). Free's live searches (5 a day, DECISIONS #18) are also higher than Plus's 2 a day. So under option B a heavy Free user gets about three times the Tilly of a paying Plus user, and "more Tilly" (sections 2 and 7) is not true. The fix for round-1 major 2 moved Plus to file 06's monthly caps but left Free on a daily cap. Free's worst case (600 turns, 150 live searches a month) is also not costed in 4.2. Suggested fix: state Free in the same unit as Plus (file 06's 40 turns a month and 5 live searches a day for the beta, or a monthly cap below Plus's 200 and 60), or set Plus's caps above Free's and recompute the worst-case cost against KES 269 net. Say in section 4.2 what the heaviest Free user costs.
2. [minor] docs/business/08-business-model.md:312 The Free cell says reminders never count against the limit, but also that Tilly sends "reminders and nudges for up to 15 people in a plan". The 16th person joins and votes but gets no Tilly reminder, so the two lines disagree. Same for Plus at 40. Suggested fix: say reminders to all members are always sent and the 15 / 40 limit applies only to Tilly's extras (asks, live searches, personal nudges).
3. [minor] docs/business/08-business-model.md:42 Section 2 still lists "bigger groups" as a Plus feature. After the fix, Free allows any group size and only the people Tilly messages differ. Suggested fix: write "Tilly messages more people in a plan".
4. [low] docs/business/08-business-model.md:312 "[assumed]" sits on the 15-person Tilly limit but the Free cell also says "anyone past 15 still joins, votes and decides, and the organiser shares the link": the link-sharing duty is new behaviour with no mark and no check against the product spec (docs/product group flow). Suggested fix: mark it [assumed] or drop it.

Round-1 majors:
- Major 1 (group cap blocks joining/deciding): fixed for joining, voting, swipes, "Let Tilly pick" and group-flow steps. Option table, safe default (line 335, no group cap), summary (line 33) and the line-322 rule agree. Leftover: finding 2 (reminders) and finding 3.
- Major 2 (Plus cost): fixed. Recomputed: 60 live asks × 3 searches × $0.005 × 129 = KES 116; at $0.02 a request 60 × 0.02 × 129 = KES 155; plus 200 turns × about KES 0.06 = KES 12; total KES 128 to 167, under KES 269 net. File 02 now prices a live ask at about $0.0066, so the doc's figure is conservative. No leftover "100 a day" or "20 a day" Plus text; the only daily Free figures are 20 messages and 5 live searches. But see finding 1.

Round-1 minors and lows:
- 3 safe default: fixed (line 335 keeps file 06 and #18). 4 Plus start: fixed ([assumed, file 06] at lines 23, 42, 69). 5 Groq: fixed ([secondary] and the org-level note).
- 6 option D: fixed (about KES -27.0M; 0.25M recomputed: 1% of 109,300 user-months × KES 229 about KES 0.25M). 7 option A name: fixed. 8 team size and low case: fixed (+4.0M and KES 1.5M in May 2028 match file 03).
- 9 readable copy: not closed. The private page stands and the hand-over says it is a default applied; Nilay has not accepted it in writing. Carry to OPEN-ITEMS.
- 10 raw check output: fixed (pasted in pbb1-fix1.md). 11 Google terms: fixed. 12 June link-outs: fixed, carried through. Recomputed: 1,733 + 30 + 70 = 1,833; result -8,263; cumulative -8,263 / -22,900 / -27,261; 6.3 -19,832 / +884; options A -50.8M, venue +0.9M, no free AI -27.5M all follow. 13 deepest point: fixed ("about KES 37-38M", method differences named, section 8 row updated). 14 vendor tool name: fixed.
- Marks: every changed figure carries one.
- Rules: diff is only 08 and the hand-over; no AI credit seen in the diff; main untouched; no secrets or people's data.
Tests: pass
Verdict: fix needed
