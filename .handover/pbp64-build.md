Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Tilly's picks for a plan now come from the plan's own Explore request: the agent builds it from the plan, asks `find_things` with the group's merged hard limits beside it, has the engine score only the cards that came back, and picks only from those.
It drops ended cards (cancelled, sold out, postponed, moved, closed), never uses the reply's "closest things", and shows no limit, no left-out count and no personal reason.
The database parts (plan facts, one merged limit set with no member in it, engine scoring of the Explore cards) are in `pitches/candidates.ts`; one line in `ask/routes.ts` still has to switch it on (below).

Files changed:
- services/agents/src/suggest/agent.ts (new: `planExploreRequest`, `isEnded`, `pickableCards`, `planSafeReply`, `ExplorePicksPort`, `exploreCandidates`; `SuggestAgent` takes an optional `explore` port; `choosePicks` takes an optional per-area cap)
- apps/api/src/modules/pitches/candidates.ts (new: `groupLimitsOf`, `explorePicksPort`)
- services/agents/test/suggest-explore.test.ts (new, 20 tests)
- apps/api/test/pitches-group-limits.test.ts (new, 6 tests)
- apps/api/test/pitches-candidates.test.ts (new, 3 database tests)
- .handover/pbp64-build.md

Wiring files touched: none. The wiring is named under "What is left or risky".

Tests run and result:
- `cd services/agents && npx vitest run test/suggest-explore.test.ts test/go-live.test.ts`: pass.
  ```
  Test Files  2 passed (2)
       Tests  48 passed (48)
  ```
  (20 new in `suggest-explore.test.ts`; the 28 in `go-live.test.ts` include the older suggest-agent tests, all still pass.)
- `cd services/agents && npx tsc --noEmit`: pass, no output.
- `cd services/agents && npx eslint src/suggest test/suggest-explore.test.ts`: pass, no output.
- `cd apps/api && TEST_DB_REUSE=1 npx vitest run test/pitches-group-limits.test.ts`: pass (no database needed).
  ```
  Test Files  1 passed (1)
       Tests  6 passed (6)
  ```
- `cd apps/api && npx tsc --noEmit`, looked at only `src/modules/{pitches,ask,plans}` and `test/`: no errors in them. The full run still prints errors in `packages/ranking` and `services/notify` (their packages are not installed in this cloud session); they are not in files I changed.
- `cd apps/api && npx eslint src/modules/pitches test/pitches-candidates.test.ts test/pitches-group-limits.test.ts`: pass, no output.
- `apps/api/test/pitches-candidates.test.ts` (3 tests): **not run, needs the database** (no Docker in this cloud session). Written to run on the server with `pnpm test:db` then `npx vitest run test/pitches-candidates.test.ts` from `apps/api`. It must be run before this part is merged.
- No CI, no workflow, no full suite (repo rule 11). I built `packages/huddle-engine` and `packages/geo` (`dist`, git-ignored) only to typecheck the API.

Self-check against the brief:
- "For a fixture plan the 3 picks are all in the Explore reply for the same request": `suggest-explore.test.ts` "asks once, with the Plan request and the group limits beside it, and picks 3 of the cards it got" records the one `find_things` call, checks it equals `planExploreRequest(facts)`, asks again for the same request and checks every pick is a card of that reply, and that the old search was never asked. "never picks what the engine knows but the reply did not hold" gives the engine an outsider with score 99; it is never picked. "never uses the closest things of an empty reply" and "picks nothing, uses no run and does not fall back ... when find_things fails" cover the two other ways out. The database version (real plan, real places, real `DbCatalog.findThings`) is in `pitches-candidates.test.ts`: not run.
- "none is ended": "a cancelled, sold out, postponed or closed card never becomes a pick, even at the top of the engine score" and the flag table in "ended cards"; on the made-up fixtures, the cancelled Westlands jazz night and the sold-out Kilimani night (`ev_031`, `ev_030`) are in neither the reply nor any pick. In `rank` (database) a place must also be listed and not closed, as `createPitch` requires. Database test: a `closed_temporarily` place and a cancelled event are never picked (not run).
- "nobody's private limit is shown": the limits go to `find_things` in its options, never in the request (the request schema is strict and the test checks its text has none of the words). The pick words, flags, saved rows and audit entries are checked for the limit words and for any left-out count or personal reason ("nobody's private limit is shown" group in `suggest-explore.test.ts`). `groupLimitsOf` makes one set with no member id in it (test: the same set whoever holds the need). `planSafeReply` strips `leftOut`, `empty`, and reasons from a reply when a Plan screen needs it. Database test (not run): a private budget cap, allergy and "not tonight" word, and the organiser's first name, appear nowhere in the request, the answer or the pitch rows.

Known limits:
- Places only are picked, as before: `savePicks` (in `ask/suggest.ts`) saves only places, so `rank` scores only place cards. Event and thing-to-do cards are in the reply but are not candidates yet.
- The plan's own budget a head is not a plan column yet (it comes with `pbp62`), so the request carries no `pricePerHeadMax` today. Members' private caps still bind: the lowest one goes into the limits and the engine checks each cap again. When `pbp62` stores it, set `pricePerHeadMax` in `planFacts` (`pitches/candidates.ts`).
- The request is sent with `source: "plan"`, `limit: 40` (a wider pool than Tilly's 8 so the engine's cut still leaves 3). The spec lets either `plan` or `tilly` be used for `for: { plan }`; the order is the same.
- Age is left to the engine on purpose: the search's "18+ likely" guess for drinks venues would have been stricter than the engine for adults who have not declared 18+ yet.
- A Plan that names an area gets no "2 per area" cap (every card is in that area, so the cap would hold the picks to 2). A whole-city Plan keeps it.
- This session's `find_things` (`DbCatalog.findThings`) still has the `ranking.explore()` seam open (`pex30`/`pex35`); my code works on its current answer and will on the real one.

What is left or risky:
- **Wiring, one line, in a file this part may not touch:** `apps/api/src/modules/ask/routes.ts` line 112, `new SuggestAgent({ ports: suggestPorts(deps, rt.catalog, user.userId), audit: rt.tilly.audit })`, must become `new SuggestAgent({ ports: suggestPorts(deps, rt.catalog, user.userId), audit: rt.tilly.audit, explore: explorePicksPort(deps, rt.catalog, user.userId) })`, with `import { explorePicksPort } from "../pitches/candidates";`. Until then the live route keeps the old search and the Done-when holds only in the agent and database tests, not on the live route. (The old ports stay in use for the run cap, the pitched ids and saving.)
- `services/agents/src/index.ts` does not export the new names (`planExploreRequest`, `ExplorePicksPort`, ...); `pitches/candidates.ts` imports them by path, as `ask/catalog.ts` does for the Explore code. Add them to the index when that file is next open.
- Run `apps/api/test/pitches-candidates.test.ts` on the server before merge.
- `pbp65` (re-plan) can call the same agent with trigger `replan`; it reads the plan's request freshly each time, which is what that row wants.

## Founder said
nothing
