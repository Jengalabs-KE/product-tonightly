Status: finished
Model and effort I ran as: opus, medium

What I did: Wrote `docs/business/08-business-model.md`, one current business model on the 8 Dec decisions (free data, free AI hosts, no vendor), with every figure marked. It includes the B2 decision row and a labelled venue-income scenario. Checked free-tier limits first-hand on 8 Dec: Cerebras has no free tier that renews, and Groq's binding limit is tokens. Added the 08 row to the index and published a readable private page.

Files changed:
- docs/business/08-business-model.md (new)
- docs/business/00-INDEX.md (one row)
- .handover/pbb1-build.md

Wiring files touched: docs/business/00-INDEX.md

Tests run and result:
- `git diff --name-only origin/oracle/pbb1...HEAD` (run as `FETCH_HEAD...HEAD` after `git fetch origin oracle/pbb1`, base e85520b): pass. Output: `.handover/pbb1-build.md`, `docs/business/00-INDEX.md`, `docs/business/08-business-model.md`.
- `grep -n "KES" docs/business/08-business-model.md`: pass. A script listed every KES line without a [confirmed], [secondary] or [assumed] mark. Only four headings were left (lines for "Prices in KES", the cost table header, and the two "KES thousands" table titles). Each was read by hand.
- `grep -n -i "claude\|tonightly" docs/business/08-business-model.md`: pass. Output is line 5 only, the readable-copy link.

Self-check against the brief:
- 08 covers who pays (s2), prices in KES (s3), unit economics (s4), break-even (s5) and a three-year view (s6). The headings match Step 3 items 1 to 8: summary s1, streams s2, prices s3, unit economics s4, break-even s5, three years s6, decision row s7, changes s8, plus known limits s9.
- Every figure is marked: see the KES check above. The tables carry a mark per row or a mark on the table, and each figure takes the weakest mark of its inputs.
- Totals were recomputed with a throwaway Python model kept outside the repo; the working is below. Every yearly total was re-added by hand from the rounded rows.
- The costs reflect free data, free AI and no vendor. Section 4.1 gives the hard free limits, each with its link and the date 8 Dec 2026. Section 4.2 shows the cost per user inside and past the free limits. Section 4.3 gives the cost of passing them: KES 3.6 a user a month more, about KES 27,000 a month at 10,000 users. Section 4.4 sets the vendor line to KES 0 under DECISIONS #46.
- Section 7 has four options (A to D), the recommendation B with its reason, and the safe default. It names the venue-income conflict, and s2 shows the conflict plainly.
- `grep -n "08-business-model" docs/business/00-INDEX.md`: one row, after 07.
- This hand-over says finished and is pushed.

Working (KES thousands, base case 6.2):
- Income 2027: 1,673 + 30 + 70 + 0 + 0 + 0 = 1,773.
- Income 2028: 16,317 + 2,475 + 3,500 + 2,467 + 1,977 + 408 = 27,144.
- Income 2029: 66,699 + 17,599 + 11,410 + 13,155 + 11,718 + 2,323 = 122,904. The table shows 122,903, the unrounded model total; it is footnoted.
- Costs 2027: 1,372 + 6,270 + 1,430 + 1,024 = 10,096.
- Costs 2028: 10,506 + 21,360 + 6,000 + 3,914 = 41,780. The table shows 41,781, the unrounded total; footnoted.
- Costs 2029: 37,356 + 61,200 + 14,400 + 14,309 = 127,265.
- Results: −8,323; −14,637; −4,361. Cumulative: −8,323, −22,960, −27,321.
- Users: link-outs on 99,500 user-months in Jul–Dec 2027 at 16.81. The year-end users 30,000 / 120,000 / 400,000 grow at a steady monthly rate in 2028 and 2029, giving 824,922 and 2,933,101 user-months.
- Venue scenario 2028: Pro 1,950 venue-months × 2,500 = 4,875. Fees 0.12 × 824,922 × 30% × 100 = 2,970. Total 7,845. Costs 3,600 + 15% × 7,845 = 4,777.
- Venue scenario 2029: Pro 8,150 × 2,500 = 20,375. Fees 0.12 × 2,933,101 × 50% × 100 = 17,599. Total 37,974. Costs 7,200 + 5,696 = 12,896.
- Venue scenario results: −11,569 in 2028 and +20,716 in 2029. Cumulative +824.
- Break-even 2028 contribution: 22.78 + 4.33 − 11.30 = 15.8 a user a month.
- Break-even users: lean 2028 94,600 / 15.8 ≈ 6,000. Base 2028 2,186,000 / 15.8 ≈ 138,000. Base 2029 6,092,000 / 25.2 ≈ 242,000.
- Free AI capacity: Groq 200,000 tokens a day ÷ 3,400 tokens ≈ 59 turns × 3 models = 176, plus 1,000 assumed on Gemini = 1,176 a day. That ÷ (0.82 × 0.6) ≈ 2,391 monthly users.
- Cross-check: 2029 base income is KES 122.9M, the same as file 03's base case.

Decision row for Nilay:
- A: free for everyone until the gate. Three-year result about −50.9M.
- B (recommended): Free gets the full group flow and Explore, Tilly at 20 messages a day with 5 live searches, and groups up to 15. Plus is KES 299 (Tilly 100 a day, priority booking, groups up to 40, no promoted cards) and Plus Group KES 799; both and the KES 99 pass start Jan 2028. Venues stay free except prepaid promoted spots. Result −27.3M.
- C: B plus Venue Pro at KES 2,500 and KES 100 a seated booking from Jan 2028. Needs a new decision replacing #37. Result +0.8M.
- D: B with Plus on sale from the Apr 2027 launch.
- Recommendation: B. Run a venue-pay test with the 50 busiest venues at the Oct 2027 gate and decide C then. Safe default: B on paper, nothing sold until B3, venue income stays parked.
- Readable copy: https://claude.ai/artifact/VpvLV6CfQvickw8B9ej18y. This is a private page, not a Claude Doc: no Claude Docs connector was attached in this session.

Known limits:
- The three-year view is a yearly model. The deepest cash point (about KES 37M, mid-2029) is estimated from file 03's monthly model, not modelled here.
- The Gemini Flash-Lite daily limit is not published; 1,000 a day is assumed.
- Groq's table is a summary; the account page has the final limits.
- Commercial-use terms of the free AI tiers were not checked.
- The B2 limits (20 and 100 Tilly messages a day, groups of 15 and 40) are new assumptions.

What is left or risky:
1. plan/19 FA2 names Cerebras as a free host. It has only a $5, 30-day trial that needs a payment card, so it is a paid item for Nilay (decision 40).
2. Gemini's free tier may use prompts to improve Google's products. FA5 (no personal data in prompts) is a must.
3. These lines in files 00 to 06 are now out of date. They are listed in 08 section 8 and were not edited, because they are read-only for this part:
   - 00-INDEX "Headline numbers" (lines 29–40) and the founder-decisions bullet on the vendor (line 54)
   - 01 lines 9, 63, 198, 209, 240 and 258 (the bought Google Maps vendor data)
   - 02 lines 40–41, 53, 73, 91, 100 and 112, plus the section 8 break-even table (lines 171–183)
   - 03 lines 26, 89–90 and 147–191 (base costs and the vendor)
   - 06 lines 22–23 (Free tier Tilly limits, if Nilay picks B)
4. The private page is not shared yet. Nilay can open it as owner; anyone else needs it shared from the page's Share menu.

## Founder said
nothing
