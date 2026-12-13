Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed majors 1 to 4 (Pitch a spot hours, advisory date, For You events, Tilly finder through the engine) with tests. Major 5 is done in part (neighbours passed); the rest is the allowed fallback, named in STATUS.md.
Files changed: packages/ranking/src/engine/suggest.ts, types.ts; packages/ranking/test/engine.test.ts; apps/api/src/modules/places/picks.ts, discovery.ts; apps/api/src/modules/pitches/routes.ts; apps/api/src/modules/ask/engine.ts, catalog.ts, suggest.ts; apps/api/test/engine-paths.test.ts; apps/api/src/modules/ask/test/find-things.test.ts; STATUS.md; .handover/ps39-fix1.md
Wiring files touched: STATUS.md
Tests run and result:
- packages/ranking `npx vitest run` : pass. Test Files 13 passed (13), Tests 293 passed (293); test/engine.test.ts alone: Tests 38 passed (38)
- apps/api `TEST_DB_REUSE=1 npx vitest run test/engine-paths.test.ts test/picks-eval.test.ts`: pass. Test Files 2 passed (2), Tests 14 passed (14)
- packages/contracts `npx vitest run`: pass. Test Files 3 passed (3), Tests 26 passed (26)
- typecheck (tsc --noEmit) of ranking, api, agents: clean. Lint of ranking and api: clean.
- NOT RUN (no database or Docker daemon here): in apps/api `npx vitest --config src/modules/ask/vitest.config.ts run` (includes my two new find-things cases: advisory hide, started event) and the contract tests for discovery and plans (`npx vitest run test/contract/wiring.test.ts test/contract/plans.test.ts`). Run these on jenga-cloud where Docker is.
Findings:
1 fixed: `pitchIdeas` runs the Huddle hours check (`groupChecks`, taken out of `suggestPorts`) and passes it to `pitchIdeasFrom`, which sets `openAtAsk`. Test: engine-paths "Pitch a spot: a place the group check finds closed in the Plan's Saturday window is not an idea".
2 fixed: advisory matches the use date (city date of time minus 5 hours; events by their own start). Tests: engine.test "advisory dates across midnight" (5 cases).
3 fixed: `find_things` (`catalog.ts` `things`) orders through `orderThings` with advisories, drops started events, events first tonight. `askPicks` (the 50-ask set) calls the same `orderThings`. Tests: engine-paths "Tilly's chat finder orders through the engine" (runs); find-things DB cases (NOT RUN). New score: 48 of 50 (English 34 of 35; Swahili, Sheng and mixed 14 of 15, failure rate 6.7%), same as before; failures A35 and S07. No rubric, asks or catalogue edited. Limit: the reply has no top-level advisory text (explore.ts is off limits); a warn note goes on the card flags and a hide is counted in `leftOut.advisory`.
4 fixed: new `eventsUntil` on the engine ask; For You and Nearby feeds pass 7 days; places still use the day window; advisory loader reads to that date. Test: engine.test "events later in the week" and engine-paths "For You keeps a Saturday gig on a Wednesday".
5 partly: neighbours now passed for Pitch a spot and Tilly suggest. NOT done: `week_open`, friends' saves and trending counts in the ranking display, asker budget and tastes, `trendRow` in the Trending feed. These need a new migration on the ranking functions that I could not test without a database, so STATUS.md says T6 and T22 are met for them only in the eval.
6 to 14: left (not mine).
Self-check against the brief:
- Pitch a spot no closed place: tested (engine-paths).
- Tuesday hide leaves Monday: tested across midnight (engine.test).
- Tilly chat finder through engine, hides advised area, drops started events: pure test runs; DB test written, NOT RUN.
- 50 asks through the same function, 48 of 50, Swahili/Sheng failure 6.7%: picks-eval passes.
- For You keeps later events: tested.
- Live rows hours/friends/trending: NOT met, named in STATUS.md (allowed fallback).
- Existing tests pass, responses only gain fields: ranking, contracts, api pure tests pass; no contract change; DB suites NOT RUN.
Known limits: no database here, so DB tests are unrun. For Pitch a spot, `groupChecks` adds one Huddle check per request. In the finder, engine ordering replaced the old interleave of places and events when not tonight. I used `sed -i` once for a rename (lint made `useDate` look like a React hook).
What is left or risky: run the NOT RUN tests on the server first; if the find-things DB cases or `contract` suites fail, check `things()` in catalog.ts (engine drops events with no valid start, and a place with a category outside the going-out set unless asked). Findings 6 to 14 and major 5's migration remain.

## Founder said
nothing
