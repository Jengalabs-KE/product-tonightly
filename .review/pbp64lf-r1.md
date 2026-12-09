# Review: pbp64lf, round 1

Reviewer: fresh review session, opus, effort high. Did not write this code.
Change reviewed: `git diff 432894cc..origin/oracle/pbp64lf` (3 lines in `apps/api/test/pitches-candidates.test.ts`, plus the
build hand-over).
Main used: `0d9fafc6` (fetched 9 Dec 2026, 01:56 UTC; it had not moved since the build).

Round: 1
Findings: 0
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean

## Short answer

The fix is right, and it does not hide a product bug that this change set brings in. The route case failed because the
test made its area after the shared runtime had already read and cached the area list. I proved it: without the added
line the route's catalog finds 0 cards for the Plan's area while a fresh catalog finds 5, and the agent logs
`suggest.ran` with 0 candidates, not `suggest.explore_failed`. So it was an empty search, not a swallowed error. With the
line, the same case picks 3 of the 5. The cache is older than pbp64 and is a note below, not a finding.

## Round 1 earned? (decision 144 (6))

- The build brief has a "Done when" with a test per point: yes (copied into the review brief).
- The builder ran the tests the diff touches, plus lint and typecheck of `apps/api`, and pasted the output: yes
  (`.handover/pbp64lf-build.md`, "Tests run and result").
- Self-check against the brief, with known limits: yes.

All three hold, so round 1 was earned.

## 1. Does the change do what the goal says, and nothing extra?

Yes. The diff has one `await env.rebuild({ liveWeb: false, noModelKey: true })` line and a two-line comment in the route
case, plus the build hand-over. No product code changed, no debug logging, no other test changed.

## 2. Is the claimed cause the real one?

Yes. The chain, from the code:

- The route builds its agent from `rt.catalog`, the shared runtime's `DbCatalog` (`apps/api/src/modules/ask/routes.ts:113`).
- Building the runtime calls `catalog.areaRows()` (`apps/api/src/modules/ask/runtime.ts:173`), so the list is cached in
  `beforeAll`, before the test makes its area.
- `areaRows` keeps that list for 10 minutes (`apps/api/src/modules/ask/catalog.ts:186`).
- The Plan's area goes into the Explore request as a slug (`apps/api/src/modules/pitches/candidates.ts:99`,
  `planExploreRequest`). The catalog turns it back into an area through the cached list. An area it does not know maps
  to the all-zero id: "search nothing rather than the whole city" (`catalog.ts:223`). So the search returns 0 cards.

Proved with a run (a throwaway probe file, deleted, never committed; branch, 62 migrations). The same route case, once
without and once with `env.rebuild`:

```
PROBE {"rebuild":false,"status":200,"kind":"nothing_fits","actions":["suggest.ran {\"trigger\":\"picks\",\"candidates\":0,\"picks\":0}"],"runtimeCards":0,"freshCards":5,...}
PROBE {"rebuild":true,"status":200,"kind":"picked","actions":["suggest.ran {\"trigger\":\"picks\",\"candidates\":5,\"picks\":3}"],"runtimeCards":5,"freshCards":5,...}
```

`runtimeCards` is the route's own catalog and `freshCards` a new `DbCatalog`, both for the same request. No
`suggest.explore_failed` in the audit, so no error was swallowed.

The real test file with the added line taken out (local edit, restored with `git checkout`):

```
× through POST /plans/:planId/tilly-picks ... Error: expected picks, got nothing_fits
Test Files  1 failed (1)   Tests  1 failed | 3 passed (4)
```

With the line (the branch as it is): all 4 pass (below).

## 3. Does the test still prove what it did?

Yes.

- Every assertion is unchanged: each pick must be a card of the Explore reply, in the "good" set, not over the private
  cap, not the closed place, and no private word, name or cap appears in the answer. The reply it checks against comes
  from a fresh `DbCatalog`, not the runtime, so the check is independent of the route's own catalog.
- `rebuild` uses the same options as `beforeAll` (`liveWeb: false`, `noModelKey: true`), so no model and no web path is
  switched on, and the runtime clock is the system clock as before (`runtime.ts` `build`, `o.clock` is not set). The
  route path is the same as before; only its area list is fresh.
- No leak: `rebuild` makes a new `DbCatalog` on the same `env.deps` (same database pool, no new connection), and the
  Ask runtime starts no timers (no `setInterval`/`setTimeout` in `apps/api/src/modules/ask`). The two cases after it
  build their own `DbCatalog` and do not read `env.rt`, so they see nothing different.

## 4. The 10-minute area cache

It is on `main` already (`catalog.ts:188` on `0d9fafc6`) and older than pbp64; this change set does not touch it. Not a
finding. See the note.

## 5. Rules

Only the test file and the build hand-over change. No secrets, client data or real people (made-up areas and places).
No hard-coded paths. No `main` change. No workflow or GitHub Actions change. No AI tool named in the code or commits.

## Tests run (each under `timeout 900`)

On the branch (`oracle/pbp64lf` at `413ebb00`; test database built from 62 migrations):

- `apps/api`: `npx vitest run test/pitches-candidates.test.ts test/pitches-group-limits.test.ts test/picks-wiring.test.ts`:
  `Test Files 3 passed (3)  Tests 11 passed (11)`
- `services/agents`: `npx vitest run test/suggest-explore.test.ts`: `Test Files 1 passed (1)  Tests 20 passed (20)`

On a local throwaway merge with `origin/main` `0d9fafc6` (worktree, clean merge, never pushed; test database rebuilt from
69 migrations):

- `apps/api`, same three files: `Test Files 3 passed (3)  Tests 11 passed (11)`
- `services/agents`, `test/suggest-explore.test.ts`: `Test Files 1 passed (1)  Tests 20 passed (20)`

## Notes (existing behaviour, not findings)

- In the shipped API, a Plan in an area added while the server is running gets "nothing fits" from Tilly's picks for up
  to 10 minutes, because the shared catalog still has the old area list and an unknown area searches nothing. Areas are
  added rarely, by us, so the real-user risk is small. Other area data built with the runtime (the "near" map and the
  voice word list in `runtime.ts:173-175`) is only read again on a restart. If Nilay wants new areas to show at once, a
  small follow-up in `catalog.ts` could read the list again when an area is not found. This was there before pbp64.
- The build hand-over says `origin/oracle/pbp64` did not exist as a remote branch; it does now. No effect on the work.
