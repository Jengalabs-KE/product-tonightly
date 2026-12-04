# Review: pbp64, round 1

Diff reviewed: `git diff fb84ca2a b48d2761` (6 files), and the build hand-over `.handover/pbp64-build.md`.
Reviewer: a fresh session, not the builder.

```
Round: 1
Findings: 8
Blockers: 1
Majors: 0
1. [blocker] apps/api/src/modules/ask/routes.ts:112 Confirmed: the live route `POST /plans/:planId/tilly-picks` still builds `new SuggestAgent({ ports: suggestPorts(deps, rt.catalog, user.userId), audit: rt.tilly.audit })` with no `explore` port. Nothing in the app calls `explorePicksPort`, so on the live route Tilly's picks still come from the old search (`suggestPorts().rankCandidates`). The goal ("Tilly's picks inside a plan come from the Explore request") is met only in tests; in the product nothing changes. Fix (exact): in `ask/routes.ts` add `import { explorePicksPort } from "../pitches/candidates";` and change line 112 to `const agent = new SuggestAgent({ ports: suggestPorts(deps, rt.catalog, user.userId), audit: rt.tilly.audit, explore: explorePicksPort(deps, rt.catalog, user.userId) });`. I applied this locally (not committed, reverted) and `apps/api` `npx tsc --noEmit` shows no error in `src/modules/{ask,pitches,plans}` or `test/pitches*`. `ask/routes.ts` is outside this row's Owns, so the orchestrator must give it to this row's fix round or schedule a wiring part; then run `pitches-candidates.test.ts` through the route as well.
2. [minor] services/agents/src/suggest/agent.ts:231-240 The new `try` catches every error from `this.candidates()` and from `ports.pitchedIds()`, including a database outage, a "No such Plan" or a code bug, and answers "Nothing new fits everyone right now" while dropping the error (audit holds only `trigger`). The person gets a wrong reason and ops cannot see why. Fix: keep `pitchedIds` outside the catch; catch only the `exploreCandidates` call; write the error class or code (never its message, which could hold request text) into the `suggest.explore_failed` audit detail.
3. [minor] apps/api/src/modules/pitches/candidates.ts:58,65 `groupLimitsOf` sends the lowest cap as `budgetMaxKes` with no margin, but the engine passes a place up to cap + 10% (`packages/huddle-engine/src/filters.ts:148`, `config.budgetMargin`). The search now drops places the engine would allow, so the picks are narrower than the engine's own rule and than the old route. Fix: send `Math.floor(cap * (1 + budgetMargin))` from the engine config, or write down that the search is meant to be stricter.
4. [minor] services/agents/src/suggest/agent.ts:115-116 The request goes out with `source: 'plan'`, `limit: 40`. Spec `docs/product/20-explore-and-things-to-do.md` line 425 says Tilly's `find_things` sends `source: tilly`, `limit` at most 8, and the Explore screen's default is 20. "Same request" holds for the agent's own request, but a member who opens Explore for this Plan (limit 20) may not see a pick that came from cards 21-40. Fix: record the Plan-picks request (source and limit) in spec 20 and make the Plan's Explore screen send the same, or use the screen's limit here.
5. [minor] apps/api/src/modules/ask/catalog.ts:459 (not in this diff) `findThings` still fills `leftOut` for a `for: { plan }` request, which spec 20 (lines 254, 268, 357) says is never sent for a Plan. This part keeps the reply inside the agent, so nothing leaks today, but the helper written for it, `planSafeReply` (agent.ts:136), is used nowhere. Fix: apply `planSafeReply` (or skip `leftOut`) inside `findThings` when `for` is a plan (owner of `catalog.ts`), or drop the unused helper from this part.
6. [minor] services/agents/src/suggest/agent.ts:105-110 A Plan window longer than one city day (a weekend Plan) becomes `window: 'day'` on the start date with every day part, so places open only on the later days are never in the reply. The engine still checks the window, so nothing unsafe is picked; the picks are just thinner. Fix: use `window: 'weekend'` (or one request per day) when the window crosses a city day, or name it in the known limits.
7. [minor] apps/api/src/modules/pitches/candidates.ts:74-150 The old route widened to the whole city when the Plan's area had fewer than 5 open places (`ask/suggest.ts:58`); the Explore path does not, so a Plan in a small area now gets fewer than 3 picks or "Nothing new fits". This follows from "picks only from the reply", but it is a user-visible change the hand-over does not list. Fix: name it in the known limits and in spec 20 (or, if wanted, a second request `where: city` that the Plan screen also shows).
8. [low] services/agents/src/index.ts The new names (`planExploreRequest`, `ExplorePicksPort`, `exploreCandidates`, ...) are not exported; `candidates.ts` imports them by deep path. The builder named this. Fix: export them from the index when that file is next open.
Tests: pass
Verdict: fix needed
```

## Was round 1 earned (decision 144 (6))

Yes. The hand-over has a "Done when" self-check with a named test per edge case (ended, outsider card, empty reply's closest things, failing `find_things`, privacy words, merged limits), pasted output for the touched tests, typecheck and lint, and a known-limits list. The database test was not run, and the hand-over says so.

## The plan row's "Done when"

- **For a fixture plan the 3 picks are all in the Explore reply for the same request: not met on the live route, met in the agent.** `suggest-explore.test.ts` ("asks once, with the Plan request and the group limits beside it, and picks 3 of the cards it got"; "never picks what the engine knows but the reply did not hold"; "never uses the closest things of an empty reply"; "picks nothing, uses no run and does not fall back when find_things fails") passes. `exploreCandidates` filters the engine's answer back to the reply's `kind:id` set, so even a wrong `rank` port cannot add an outsider. On the live route the port is not wired (finding 1). The database version (`pitches-candidates.test.ts`) was not run (needs the database).
- **None is ended: met (by reading and agent tests).** Events and things to do are never candidates (`rank` keeps places only). Places must be `listing_status = 'live'` and not `closed_permanently`/`closed_temporarily` in SQL (column names match `catalog.ts` `findByName`). `isEnded` covers the event flags `eventCard` writes (`cancelled`, `sold out`, `postponed`, `moved`). Agent test "a cancelled, sold out, postponed or closed card never becomes a pick" passes. Database test (closed place, cancelled event) not run.
- **Nobody's private limit is shown: met (by reading and attack).** The merged limits go to `find_things` in `opts`, never in the request (strict schema; test checks the request text). I followed them through `DbCatalog.search` -> `ranking.search` (`packages/ranking/src/client.ts`, migration `b25_02_search.sql`): no insert or log of the limits. Audit entries hold only the trigger and counts; the failure path drops the error text. The merged set holds no member id (`groupLimitsOf`; group-limits test passes). The reply's `leftOut` never leaves the agent. Pick words and flags come from `pickReason` and `flagsOf`, which say personal limits only as their effect. Group of two: the cap filter removes the same places the engine already failed on the old route (the engine fails over-cap places too), so the picks reveal no more about the other member's cap than before; the merged limits themselves never leave the server.

## Look-for items

1. Does the goal, nothing extra: yes in the agent; `planSafeReply` is unused extra (finding 5).
2. Wiring: confirmed not wired; blocker (finding 1), exact fix given and typechecked locally.
3. Privacy: no leak found (above).
4. Picks: in the reply, never ended, empty reply and failing `find_things` use no run and do not fall back (tests pass); the engine still checks every limit (`choosePicks` takes only `eligible`; `rank` returns the engine's verdict, ineligible included).
5. Builder's named limits: places only, and no Plan budget a head in the request yet. Both are true and disclosed; neither breaks this row's Done-when.
6. Tests: below.
7. Rules: no `main` change; the diff touches only the six files listed; no vendor name in the diff; fixtures are made up (Amani, Brian, made-up areas and places); no secrets.

## Checks run

- `cd services/agents && timeout 900 npx vitest run test/suggest-explore.test.ts test/go-live.test.ts`: pass, 2 files, 48 tests.
- `cd services/agents && timeout 900 npx tsc --noEmit`: pass, no output.
- `cd apps/api && TEST_DB_REUSE=1 timeout 900 npx vitest run test/pitches-group-limits.test.ts`: pass, 1 file, 6 tests. (Without `TEST_DB_REUSE=1` the global setup tries to start the database and fails; it also needed `@tonightly/huddle-engine` and `@tonightly/geo` built, git-ignored `dist`.)
- `apps/api/test/pitches-candidates.test.ts`: **not run, needs the database** (batched server database gate). Read for correctness: it seeds a fresh area, a closed place, an over-cap place and a cancelled event, and checks the picks against a second `findThings` with the same request and limits. Area slugs round-trip (`slugOf(area.name)` in `planFacts`, `areaNames` matches `slugOf(a.name)`).
- Extra: the one-line wiring of finding 1 applied locally, `apps/api` `npx tsc --noEmit` filtered to the touched modules: no errors. Reverted, not committed.
- Not run: lint, full suites, CI (repo rule 11).
