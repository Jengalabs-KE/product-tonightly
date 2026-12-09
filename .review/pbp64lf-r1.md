# Review: pbp64lf, round 1 (draft)

Reviewer: fresh review session, opus, effort high. Did not write this code.
Change reviewed: `git diff 432894cc..origin/oracle/pbp64lf` (one test file, 3 lines; the build hand-over).
Main used: `0d9fafc6` (unchanged since the build ran).

Draft: findings below are from reading the code. Test runs still to come.

## Round 1 earned? (decision 144 (6))

- The build brief has a "Done when" with a test per point: yes (copied into the review brief).
- The builder ran the tests the diff touches, plus lint and typecheck of `apps/api`, and pasted the output: yes
  (`.handover/pbp64lf-build.md`, "Tests run and result").
- Self-check against the brief, with known limits: yes.

## Is the claimed cause right? (from the code)

- The route (`apps/api/src/modules/ask/routes.ts:113`) builds its agent from `rt.catalog`, the shared runtime's
  `DbCatalog`.
- `setAskRuntime` calls `catalog.areaRows()` when it builds (`apps/api/src/modules/ask/runtime.ts:173`), so the area list
  is cached from `beforeAll`, before the test makes its area.
- `areaRows` keeps that list for 10 minutes (`apps/api/src/modules/ask/catalog.ts:186`).
- The Plan's area reaches the search as a slug (`pitches/candidates.ts:99`, `planExploreRequest`), and
  `areaNames`/`areaIds` resolve it through the cached list. An area not in the list maps to the all-zero id:
  "search nothing rather than the whole city" (`catalog.ts:223`). So the search returns 0 cards, and the agent returns
  `nothing_fits` with no error thrown. This matches the builder's account.
- The cache is on `main` already (`catalog.ts:188` on `0d9fafc6`); pbp64 did not add it.

(Test runs with and without the line: pending.)
