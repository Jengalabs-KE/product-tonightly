# Hand-over: ps04 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/ps04-rev2-a1-7oipuw (from origin/oracle/ps04, tip d6a0b527)
Report: `.review/ps04-r2.md`. 4 findings: 0 blockers, 0 majors, 3 minors, 1 low. Tests: pass. Verdict: minors only.

## Round 1 minors
1. Fixed. Line 9 gives the paraphrase without quotation marks. The only quote is #46's, word for word.
2. Fixed. Line 210 says "Before 8 Dec ... now applies only if B27 is switched on".
3. Fixed. Line 79 limits Google live calls to the free allowance, and only if plan/18 clears the terms.
4. Fixed. The "Built here" text is gone from 08 and from DECISIONS (main's #45 and #46 are used). Line 48 says only `main` counts as built.
5. Fixed. Guardrails 3, 4 and 6 say plainly: no CAPTCHA solving, no paid unblocking or proxies, stop on a block.
(6 is also fixed in to-do item 6. 7, plan/16, is outside this task.)

## Look for
1. Sources and guardrails: every #46 source and guardrail is named. None is weakened. "No proxies" is a little stricter than #46 and matches plan/19 2.14. One clash: line 24 "short credited reviews from a free API" against guardrail 7, "store venue facts and trend counts only" (finding 2).
2. Jobs: all 10 jobs have a row with kill switch and freshness alert, and scraped jobs stop on a CAPTCHA, block or login challenge (guardrail 6, line 167). Google Maps has no schedule (finding 1). Takes are marked "not applicable (ours)", with reasons.
3. Built claims: nothing is overclaimed. discovery purge-source, alerts and the cron install are on `main`, and B27 (services/vendor-import) is on `main`. The doc understates: `services/ingest` (Overture and OSM loaders) is on `main` but not listed (finding 3).
4. DECISIONS.md against origin/main: differs only on rows 24 and 35 and to-do item 6. No decision is added or reworded. `main` has no newer DECISIONS change since the fix.
5. No line left contradicting #46. The grep hit (line 34) is guardrail 6 itself. "forbid" at line 83 is about Google's terms. The Google key suspension risk is stated for Nilay (lines 42 to 44, plus an open point). Wording at line 63 could read as if the no-bypass line was dropped (finding 4, low).
6. The founder quote at line 9 matches main's #46 word for word. No secrets or personal data. No AI product name in the docs (the fix hand-over names its model tier, which the brief asks for).

## Tests
- name-only: only the three files. diff --check: no output. DECISIONS diff read. grep read (one hit, fine).
- No code changed, so no suite, lint or CI run (rule 11).

## Founder said
nothing
