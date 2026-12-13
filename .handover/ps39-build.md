Status: finished
Model and effort I ran as: opus, medium (Mac seat mac-sprint-ps39, branch mac/ps39-build-a1)
What I did: Built one suggestion engine in packages/ranking (hard filters first, then score, signals and a one-line reason from facts we hold; trending against own and category normal with a floor; three rows; area/date advisories). Built the 50-ask set (15 Swahili/Sheng/mixed, one protest day) with rubrics written first, a runner and a hand-score sheet: 48 of 50 pass. Moved Today/Explore feeds, Pitch a spot (new route), Tilly suggest and Tilly pick onto the engine.
Files changed:
- packages/ranking/src/engine/{types,signals,suggest,index}.ts (new), packages/ranking/src/index.ts, packages/ranking/test/engine.test.ts (new)
- apps/api/src/modules/places/picks.ts (new: one row-to-engine mapping and the pure ordering step of each caller), places/advisories.ts (new), places/discovery.ts (getFeed)
- apps/api/src/modules/ask/engine.ts (new: Tilly's parse to the engine's ask), ask/suggest.ts (rankCandidates), plans/tilly-pick.ts, pitches/routes.ts (pitchIdeas)
- services/agents/src/suggest/agent.ts (RankedCandidate.reason; pickReason uses the engine's line)
- services/agents/eval/picks/{catalogue,asks,run}.ts (new), services/agents/eval/reports/picks-50-2026-12-09.md and -hand-score.csv (new), reports/README.md
- apps/api/test/engine-paths.test.ts, apps/api/test/picks-eval.test.ts (new)
Wiring files touched:
- packages/contracts/src/discovery.ts: add-only. EngineMatch/EngineSignals; FeedItem.match optional; FeedResponse.advisories optional; PitchIdea/PitchIdeas.
- packages/contracts/src/plans.ts: add-only. TillyPickProposal.matchScore optional.
- packages/contracts/src/routes.ts: new route pitchIdeas GET /plans/:planId/pitch-ideas (user, read).
- supabase/migrations/20261209000100_ps39_area_advisories.sql: private.area_advisories (service role only, RLS on).
Tests run and result (Mac, through the shared heavy lock; API database TEST_DB_NAME=tonightly_ps39):
- packages/ranking pnpm test; typecheck; lint: pass. "Test Files 13 passed (13) / Tests 286 passed (286)"; engine.test.ts 32 of 32 after the last reason fix, typecheck and lint clean.
- packages/contracts pnpm test; typecheck; lint: pass. "Test Files 3 passed (3) / Tests 26 passed (26)"
- services/agents vitest run test/go-live.test.ts eval/eval.test.ts eval/suites.test.ts eval/explore-asks.test.ts; typecheck; lint: pass. "Test Files 4 passed (4) / Tests 90 passed (90)"
- apps/api typecheck; lint: pass (0 errors).
- apps/api route-table, contract/wiring, contract/plans-lifecycle, contract/plans, privacy/no-leak, integration/plan-flow, scenarios/sc-19, engine-paths, picks-eval: "Tests 78 passed | 2 expected fail" and 1 flaky failure in contract/plans.test.ts ("a full pool of 12 replaces the pitcher's own oldest pitch": pitches made in the same instant tie on "oldest"). It passed in the run before and twice alone after ("Tests 10 passed (10)" x2). My diff does not touch createPitch.
- Final rerun after the last engine change: engine-paths, picks-eval, contract/wiring, route-table: "Test Files 4 passed (4) / Tests 36 passed (36)".
- Ask module (vitest --config src/modules/ask/vitest.config.ts: tilly-unknown-hours, find-things, ask, ...): "Test Files 6 passed (6) / Tests 76 passed (76)".
- 50-ask runner: 48 of 50 pass; English 34 of 35; Swahili/Sheng/mixed 14 of 15, failure rate 6.7%.
- Red on the starting commit: services/agents eval/explore-asks.test.ts timed out at 5 s once under load ("never calls a model ... 5983ms"); it passed in the final run.
Self-check against the brief:
- Same order on Today, Explore, Pitch a spot and Tilly apart from documented surface rules: apps/api/test/engine-paths.test.ts calls rankFeed, pitchIdeasFrom, tillyCandidates + choosePicks (suggest and pick) on one ask and rows: same order; Pitch shows 10, Tilly suggest 3 with at most 2 per area, Tilly pick 1; also the same with reversed input and under an advisory.
- No pick breaks a hard limit, is closed then, is not going out, or is a started event: engine.test.ts, one case each (budget, hours, hours at a later window, past midnight, not going out, started and out-of-window events, diet, allergy, database limits, age, alcohol-only, capacity, no surface can buy back a limit, no paid placement for Tilly).
- Score and reason from facts only: engine.test.ts reason tests, incl. a place with unknown hours and no friends ("Westlands · about KSh 1,500 a head", flagged hours_unknown) and a place opening later in the window ("open from 10:00").
- Trending: engine.test.ts. A big venue with flat activity is not trending; a rise above its own level and the floor is; below the floor or below its category's normal is not; three rows.
- Advisory warns or hides: engine.test.ts (hide, warn, other date) and protest-day ask S15 (no CBD pick, note shown).
- At least 40 of 50 pass, Swahili/Sheng failure rate written: 48 of 50, 6.7%, in services/agents/eval/reports/picks-50-2026-12-09.md.
- Existing feed, ask and pick tests pass and responses only gained fields: tests above; contract changes are optional fields and one new route.
Known limits:
- The catalogue is made up, not Nairobi's real data: 48 of 50 shows the words and the engine work together on a fixed set, not that real picks are this good. Nilay can score by hand with the CSV.
- No weight was tuned (ENGINE_WEIGHTS as first written). The score moved 24 to 48 from three general rules, listed in the report; no rubric changed (rubrics committed first, a7430ecb).
- Search rows carry no friends' saves, trending activity or weekly hours, so on live paths those signals are unknown and never stated; the engine uses them where a caller has them (the eval catalogue does). Adding them to the ranking SQL display is a follow-up.
- Feeds: the engine orders place and event cards in for_you, nearby, right_now, events_tonight, this_weekend; the SQL's "at most 3 of one category in a row" mix no longer applies to those cards.
- Advisories have a table and are read on every path, but no admin screen yet (screens come after the design); staff add rows with the service key. Dates are Nairobi dates.
- Tilly's chat finder (find_things in ask/catalog.ts) still orders its own cards; Tilly suggest and Tilly pick use the engine.
What is left or risky:
- DECISION FOR NILAY: T25 says events drop at start time, but an existing test (contract/wiring "Events tonight holds a live event tonight") expects a live event in the Events tonight list. I kept both: Today/Explore lists keep an event that is on now until it ends; every pick (Tilly, Pitch a spot) drops it at its start. If T25 should apply to lists too, remove `keepLiveEvents: true` in apps/api/src/modules/places/picks.ts and change that test.
- The two failing asks are Tilly rules-parse gaps (services/agents/src/finder/rules.ts): "food after the club" reads as nightlife; "budget ya 1000" is not read as a budget.
- Mac notes: no flock binary here; I used a perl wrapper holding flock(2) on /tmp/mac-heavy.lock (the same lock). My first API test run, before I set TEST_DB_NAME, rebuilt the default tonightly_api_test database once (about 22:55 EAT 8 Dec); every run after used tonightly_ps39. pnpm install --frozen-lockfile exits 1 here (ERR_PNPM_IGNORED_BUILDS, esbuild/sharp build scripts) but packages installed and all tests ran.

## Founder said
nothing
