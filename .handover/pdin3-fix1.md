Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Fixed review round 1 majors 1 to 4 in plan/20-p3-design-inputs.md (tab bar, social sources and privacy rule, U1 blocks and stale state, B2 and B3 rows).
Read the newer sources with `git show origin/main:<path>` (DECISIONS #40, #41, #46; plan/19 2.14, U1, B1 to B3; docs 19 and 21).
Writing only: no code changed.

Files changed: plan/20-p3-design-inputs.md; .handover/pdin3-fix1.md
Wiring files touched: none

Findings:
1. Fixed. Rules row now reads "Tab bar: Today, Explore, Plans, Activity, Me", cites DECISIONS #41; no other "Crews, You" wording remains (grep prints nothing).
2. Fixed. Section 4 "Social sources" rewritten from #46 and 2.14: TikTok Creative Center (2.14 c, Kenya listing to check) and Instaloader on Nilay's own account (2.14 d) are planned and still not computed today. Facebook, X, Stories, private groups kept. Gap 11 reworded. "Trending on social" row in 2a rewritten. #46 privacy rule added to the rules table and to the F18 swipe-card line in 2c.
3. Fixed. U1 rows added to 2a (credited photos, ratings with source, events list, "checked on") and 2b (credited photos, ratings, menus and prices, events list screen), each with status and path or step. A stale state added to 2a states; 2b states say empty, stale and error apply to each U1 block. New gap 12: docs 19 and 21 say Google ratings are never stored or shown; #46 overrides; recommendation given.
4. Fixed. B2 and B3 rows added to section 5 (daily limit, example Plus features, upgrade screen, M-Pesa payment states, design only, decision 40 and the payments rule). Notes the B1/B2 decision row may not exist: docs/business/08-business-model.md is not on origin/main and DECISIONS.md has no tier-limit row.
Minor corrected on the way: gap 1 ("unknown") now says #46 and 2.14 name the sources (finding 6, partly); 2.14 now cited in the photo, ratings, events and social blocks (finding 6).

Tests run and result:
- grep 'Crews, You': prints nothing (pass)
- grep 'Activity, Me': line 20 (pass)
- grep #46|2.14|Instaloader|Creative Center|handles: lines 21, 53, 60-62, 66, 105-109, 142, 248-251, 273, 283, 284 (pass)
- grep U1|stale|menus|credit|events list: lines 60-63, 66, 105-108, 116, 284 (pass)
- grep B2|B3|upgrade|M-Pesa: lines 265, 266 (pass)
- grep '^## ': sections 1, 2a, 2b, 2c, 2d, 3, 4, 5, 6 (pass, nine)
- grep -ci claude: 0 (pass)
- git diff --name-only origin/oracle/pdin3...HEAD: only the inputs file and this hand-over once committed

Self-check against the brief:
- Tab bar and #41: lines 20 and the two greps.
- TikTok Creative Center and Instaloader named as planned in 2.14, not computed today: section 4, line 248 onward; gap 11 reworded; 2a row 53. No line still says no route at all.
- #46 rule in rules table (line 21).
- U1 in 2a and 2b with statuses, paths and stale state: lines 60-66 and 105-116.
- B2 and B3 in section 5: lines 265-266.
- Cited paths checked with `git cat-file -e`: on branch: packages/contracts/src/places.ts, apps/api/src/modules/takes/contract.ts, apps/mobile/src/features/place/MenuTab.tsx, apps/web/app/(consumer)/events/page.tsx, apps/mobile/src/features/explore/FeedScreen.tsx. On origin/main only, marked "(on main)": DECISIONS.md, plan/19-sprint-plan-2026-12-08.md. docs/product/19-social-buzz.md and docs/product/21-trending-and-good-for.md exist on the branch and main. docs/business/08-business-model.md is named as missing.
- No code changed, no AI tool name, made-up examples only.

Known limits: Statuses for menu, ratings and events checked against paths only (grep and file listing), not by running the app. Mobile "menu route not in contracts" taken from the existing file and the review.
What is left or risky: Findings 5 to 18 still open (R2/R3a journeys, newer audit docs, GET /explore, gap 5 wording, Respia pointer, Not tonight free text, Today inventory slips, T41 in gap 9, openVoting and saves, match score, "five parts", word count, build hand-over model id).

## Founder said
nothing
