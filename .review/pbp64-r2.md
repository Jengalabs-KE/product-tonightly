# Review: pbp64, round 2

Diff reviewed: `git diff 73df5b90 b57d93fd -- apps` (3 files: `ask/routes.ts`, `test/picks-wiring.test.ts`, `test/pitches-candidates.test.ts`), with `.handover/pbp64-fix1.md`, `.handover/pbp64-build.md` and `.review/pbp64-r1.md`.
Reviewer: a fresh session. I did not write this code, and I am not the round 1 reviewer.

```
Round: 2
Findings: 4
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/ask/catalog.ts:516 Now that the Explore path is live, Tilly's picks have a smaller pool than the old live route. `find_things` searches each pass once, takes the top 40 and only then drops places closed in the window. In the 40-card cut, places take turns with events. The old route searched open places first (`searchOpenFirst`, commit e5260c0 "plplace", tested by "has an open place ranked below 31 closed ones"). A late Plan in an area with more than 40 places ranked ahead of its first open one now gets fewer than 3 picks or "Nothing new fits", where the old route found open places. Why this is minor and not major: no pick is wrong or unsafe. The Explore screen gets the same reply for the same request, so the goal holds. The method body is a declared seam (pex30/pex35). Fix (owner of catalog.ts): in `DbCatalog.things`, when `w.checkHours` is set, run each place pass twice and merge the results by id: first with `openAt: w.from`, then without. This is what `searchOpenFirst` does, and it means `search()` must pass `openAt` into the `ranking.search` filters. Add a test with 41 closed places ranked ahead of one open place in the Plan's area.
2. [minor] apps/api/src/modules/ask/test/ask.test.ts:447 and apps/api/src/modules/ask/test/tilly-unknown-hours.test.ts:104 Three existing database tests call `POST /plans/:planId/tilly-picks`, and those calls now go through the Explore path: "adds up to 3 picks ... then caps", "never pushes a member's pitch out of a full pool" and "offers a place with unknown hours in the Plan's area". The fix hand-over neither re-ran them nor lists them as must-run on the server. From my reading they should still pass: every place card gets a `/places/<id>` source; unknown hours are kept; there is no plan exclusion in `findThings`. They are still the only database proof that the old route behaviour survives. Fix: add them to the server gate before merge: `cd apps/api && npx vitest run src/modules/ask/test/ask.test.ts -t "Tilly picks for a Plan"` and `npx vitest run src/modules/ask/test/tilly-unknown-hours.test.ts`.
3. [low] apps/api/test/pitches-candidates.test.ts:113 The new route test passes with a single pick (`toBeGreaterThan(0)`), but the Done-when says "the 3 picks", and the fixture gives 5 good places in a fresh area. Fix: `expect(r.picks).toHaveLength(3);`.
4. [low] apps/api/test/pitches-candidates.test.ts:128 The leak check looks for the cap in minor units ("200000") and for "budgetCap". The merged limit holds the cap in shillings (`budgetMaxKes: 2000`), so a leak of the cap alone would not be caught. The allergy word would still catch a leak of the whole limit set. Fix: add "2000", "2,000" and "budgetMaxKes" to the list (no fixture price contains them).
Tests: pass
Verdict: minors only
```

## Round 1's blocker: fixed

- `apps/api/src/modules/ask/routes.ts:113` now builds `new SuggestAgent({ ports: suggestPorts(...), audit: rt.tilly.audit, explore: explorePicksPort(deps, rt.catalog, user.userId) })`. This is the exact fix round 1 gave.
- I re-ran the attack. I searched `apps/` and `services/` for `new SuggestAgent`, `SuggestAgent`, `rankCandidates`, `suggestPorts` and `explorePicksPort`. The only app code that builds the agent is this route; the other hits are tests. No job, worker or other route builds `SuggestAgent` for plan picks without the port. `POST /tilly/plan-pick` (`plans/tilly-pick.ts`, "Let Tilly pick") still uses `searchOpenFirst`. It is a different feature: it proposes one place before a Plan exists and does not use `SuggestAgent`. It is outside this row's "picks inside a plan".
- The new test is real. I restored the round-1 `routes.ts` in my working copy (not committed) and `test/picks-wiring.test.ts` failed: `expected "vi.fn()" to be called with arguments: [ { marker: 'deps' }, …(2) ]`. With the fix, it passes.
- Once the port is set there is no second source. When `this.d.explore` is set, a failing `candidates()` returns "Nothing new fits" before any `savePicks`, so no run is recorded and there is no fallback to `rankCandidates`. `suggest-explore.test.ts` covers this and passes.

## The live Explore path, attacked

- **A normal plan gets picks.** I checked that `planExploreRequest` always parses for real Plans:
  - head count ≤ 40 (schema allows 500);
  - the area slug comes from `slugOf` and is left out when empty;
  - the city slug has `-` turned into `_`;
  - a past date is allowed and does not throw.
  
  Places come from `ranking.search` with the group limits, then hours, sources and the 40-card cut. Every place card has a source (`/places/<id>`), so `pickableCards` does not empty a normal reply. The engine re-scores every card. A reply with too few places is finding 1.
- **A failing `find_things`.** It writes the audit entry `suggest.explore_failed` with `{ trigger }` only, and returns `nothing_fits`. No run, no fallback, no error text anywhere.
- **No private limit or left-out count.**
  - Route JSON is `{kind, picks: [{pitchId, placeId, eventId, reason, flags}], runsLeft}`. `leftOut` and `empty` never leave the agent.
  - Saved rows hold `reason` (built by `pickReason` from group-level fields) and `flags` (from `flagsOf`, group level).
  - Audit entries hold the trigger and counts only.
  - Logs: `catalog.ts` and `packages/ranking/src/client.ts` have no logging, and `ranking.search` inserts nothing.
  - Errors: the Explore path drops its errors. `savePicks` errors are rethrown as before; that is not new here.
- **Round 1 minors 2, 3 and 7, now live.** None meets blocker or major. Minor 2 gives the wrong message, not a wrong or unsafe pick. Minor 3 drops places up to 10% over the lowest cap that the engine would allow, so the picks are narrower, not unsafe. Minor 7 gives fewer picks in a small area, not wrong ones. They stay as round 1 filed them.

## The plan row's "Done when"

- **For a fixture plan the 3 picks are all in the Explore reply for the same request: met on the live route, by reading and the no-database tests. The database proof was not run.**
  - The route passes the port (`picks-wiring.test.ts`, run).
  - The agent picks only from the reply (`suggest-explore.test.ts`, run).
  - The new route database test (`pitches-candidates.test.ts`) checks every pick against a second `findThings` with the same request and limits. Not run: it needs the database.
- **None is ended: met, by reading and agent tests.** `rank` keeps only `listing_status = 'live'` places that are not closed. `isEnded` drops cancelled, sold-out, postponed and moved cards. The route test checks the closed place; the first database test checks a cancelled event. Both are database tests and were not run.
- **Nobody's private limit is shown: met, by reading and the attack above.** The route database test also checks the route's JSON for the secret words (not run; see finding 4 for a gap in its list).

## The new database test, read for correctness

`apps/api/test/pitches-candidates.test.ts:102` calls the real route through `env.app` with `call(env, { token: amani.token }, "POST", "/plans/<id>/tilly-picks", { trigger: "picks" })`. Path, body and member token match `ask/contract.ts:137`. It rebuilds the request the same way the route does, `planExploreRequest(await port.planFacts(planId))`, with `limits: await port.groupLimits(planId)`. The two catalogs are equivalent in tests: the route's runtime catalog is built with an embedder from env (none in tests) and the default clock. `findThings` has no plan exclusion, so asking again after the picks are saved gets the same cards. The area is fresh, so `good`, `dear` and `closed` are the only places in it. Weak spots: findings 3 and 4.

## Checks run

- `cd services/agents && timeout 900 npx vitest run test/suggest-explore.test.ts test/go-live.test.ts`: pass, 2 files, 48 tests.
- `cd apps/api && TEST_DB_REUSE=1 timeout 900 npx vitest run test/picks-wiring.test.ts test/pitches-group-limits.test.ts test/route-table.test.ts`: pass, 3 files, 17 tests.
- `picks-wiring.test.ts` with the round-1 `routes.ts` restored locally: fails, as it should. Restored afterwards; nothing committed.
- `cd apps/api && timeout 900 npx tsc --noEmit`: 0 errors in total, none in `src/modules/{ask,pitches,plans}` or the touched tests.
- Set-up: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `pnpm run build` in `packages/geo` and `packages/huddle-engine` (`dist` is git-ignored).
- `apps/api/test/pitches-candidates.test.ts`: **not run, needs the database.** Read for correctness (above).
- Not run: the database route tests in finding 2, lint, full suites, CI (repo rule 11).

## Rules

- No `main` change.
- The fix touched only `ask/routes.ts`, the two tests and its hand-over.
- Fixtures are made up (Amani, Brian, `made-up-<id>` areas).
- No secrets.
- No AI vendor name in the diff or the commit messages.
