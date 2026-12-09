# Review pdin3, round 2

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] plan/20-p3-design-inputs.md:265 (B2 row) says "DECISIONS.md has no tier-limit row" and does not point to the tiers already on main: `docs/business/06-tiers-and-pricing.md` and DECISIONS #19 (paid tier is "Plus Group") and #37 (Plus and Plus Group are consumer income). The row calls the paid tier "Plansy Plus" only. Add those three cites and use the decided tier names; keep the limit numbers "to be decided".
2. [minor] plan/20-p3-design-inputs.md:21 (rules row, "Every number carries its source and 'checked on' date") is presented as part of #46, but #46 does not say it. It comes from U1 and the freshness check in 2.14. Move the cite to `plan/19` U1 or reword it so it is not attributed to #46.
3. [low] plan/20-p3-design-inputs.md:20 "crews stay as a feature, not a tab" and the photo rows citing 2.14 (2.14 covers scrapers for facts, hours and ratings, not photos; photos are 2.4). Soften the first to match #41 and #32 ("Seen under Me"); drop 2.14 from the photo rows.

## Round 1 majors
1. Tab bar: **fixed**. Line 20 reads "Today, Explore, Plans, Activity, Me" and cites DECISIONS #41, which matches main (#41, 2 Dec). `grep 'Crews, You'` prints nothing.
2. Social sources and #46 privacy rule: **fixed**. Rules row line 21 holds the #46 rule (venue facts and trend counts only; no names, handles or photos of people). Section 4 (about lines 248 to 251) now names TikTok Creative Center (2.14 c, Kenya to be checked) and Instaloader on Nilay's own account (2.14 d) as planned, not computed. Gap 11 and the 2a row (line 53) agree. The text matches #46 and plan/19 2.14 on main.
3. U1: **fixed**. Stale state at line 66. U1 rows with status and path: 2a lines 60 to 63; 2b lines 105 to 108 (photo credits, ratings with source, menus and prices, events list screen, "checked on"). Empty, stale and error states for each U1 block at line 116. The cited paths exist on the branch.
4. B2 and B3: **fixed**. Section 5, lines 265 and 266. Content matches plan/19 B2 and B3. The only fault is minor finding 1.

## New errors checked
- Statuses and cited paths: all exist (`git cat-file -e` on the branch for the code and docs paths; `DECISIONS.md` and `plan/19-sprint-plan-2026-12-08.md` on `origin/main`). `docs/business/08-business-model.md` is correctly said to be missing.
- Two places disagreeing: none found. Gap 11, the 2a social row and section 4 agree. Gap 1 and the 2b ratings row agree with gap 12.
- Decision taken for Nilay: gap 12 says "#46 is newer and wins" but also "Nilay confirms" and sets docs 19 and 21 to be updated after. It is a recommendation, so it is acceptable.
- Rules: no `claude` in the file (0), no code changed, made-up examples only, no secrets or hard-coded paths.

## Tests
- `grep -n 'Crews, You'` prints nothing: pass
- `grep -n 'Activity, Me'` prints line 20, the rules row: pass
- `grep -c '^## '` prints 9: pass
- `grep -ci claude` prints 0: pass
- `git diff --name-only 2b462065 1dd7d257` lists only the inputs file and `.handover/pdin3-fix1.md`: pass
- `git cat-file -e` on every newly cited path: pass
- fix1's hand-over has its check output and a self-check: pass

Tests: pass
Verdict: minors only
