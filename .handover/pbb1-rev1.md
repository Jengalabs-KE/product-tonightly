# Hand-over: pbb1 rev1 (review round 1)

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/pbb1-rev1-a1-2gjvah, from oracle/pbb1 at d7291fa

What I did: reviewed `oracle/pbb1` against main at e85520b (`docs/business/08-business-model.md`, one row in `docs/business/00-INDEX.md`, `.handover/pbb1-build.md`). I wrote `.review/pbb1-r1.md`: 14 findings, 0 blockers, 2 majors, verdict "fix needed".

Majors:
1. The proposed Free group cap of 15, and a Tilly daily limit that does not exempt group-flow steps, can block joining or deciding a plan. File 06 has group plans unlimited on Free.
2. Plus in option B allows 20 live searches a day. A heavy Plus user then costs about KES 1,160–1,550 a month against KES 269 net, so the KES 40 cost to serve and the "heavy users fund their own cost" reason do not hold.

Recomputed with a throwaway script outside the repo: unit costs (4.2), the extra cost past the free limits, free AI capacity (4.3), user-months, every income and cost line for 2027–29, results, cumulative totals, the venue scenario, the four sensitivities in 6.4, contribution per user, every break-even case, payers needed, and options A to C. Everything matched within rounding. The users' cost line differs by at most KES 20k a year, because the doc rounds the unit rates to 7.11 and 10.75. The venue cumulative is +851 against the doc's +824, also rounding. Not matching the inputs:
- 2027 link-outs leave out June (KES 60k; low).
- Option D has no figure. I estimate about +KES 0.25M against B before checkout and store costs (minor).
- The KES 2.5M "8 Dec savings" mixes in method changes (low).
The hand-over working matches the document.

Sources read on 8 Dec 2026:
- Groq rate-limits page: the numbers match, but the page labels its table the Developer plan's base limits and says limits apply per organisation (minor).
- Cerebras: a $5, 30-day trial that needs a payment method; no free tier that renews. The build's finding holds.
- Gemini pricing: Flash-Lite's free tier is free, and free-tier content is used to improve Google's products. The rate-limits page publishes no Flash-Lite daily limit.
- Gemini terms: business use is allowed; "do not submit ... personal information" to unpaid services; only paid services may serve users in the EEA, Switzerland or the UK (minor).
- Groq's terms URL returned 404.

Tests run: `git diff --name-only e85520b...origin/oracle/pbb1` (three expected files); `grep -n "KES"` (74 lines, each table row or line marked); `grep -n -i "claude\|tonightly"` (line 5 only: the allowed link, plus a vendor-tool name, low finding); `grep -n "08-business-model" docs/business/00-INDEX.md` (line 20). Tests: pass. I ran no install, build or CI.

Files changed: `.review/pbb1-r1.md`, `.handover/pbb1-rev1.md`.

## Founder said

Nothing.
