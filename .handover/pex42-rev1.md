# pex42-rev1: review round 1 of build part buildc

Status: finished

Model: fable. Effort: high.

Reviewed `761daea1...origin/oracle/pex42` (3d104796). Report: `.review/pex42-r1.md`. Report only; nothing was fixed. Committed on `oracle/pex42-rev1-a1`, not pushed (the brief's first paragraph says commit, never push).

## Result

Verdict: fix needed. 9 findings: 0 blockers, 1 major, 3 minors, 5 lows. Tests: pass.

The major is the builder's own RISK, and it is on live pages. The events route keeps only events that START in the range. The shared Tonight and This weekend in progress start at "now". So at 21:00 a gig that started at 20:00 is gone from Events tonight, from Ask and from the home page's tonight read. The old code looked back 3 hours. Nilay should choose: change the route to match events that overlap the range, or add one look-back value to the shared settings until the route changes. Both are in the report, finding 1.

## Was round 1 earned

Yes. `.handover/pex42-buildc.md` has a self-check with a test named for each edge case, the count lines of every test run, the typecheck and lint results, the known limits and the risks.

## What I checked

- The kit copy: `git diff f31c33a5 origin/oracle/pex42 -- packages/ui-web/src/explore` prints nothing.
- Setting unset: `/explore` gives the same markup and metadata, and `revalidate = 300` is still there. The saved markup was written in commit dceaae1a, which touched no page file. Any value but `fixtures` keeps the old page.
- Window maths at 00:00, 05:00, 17:00, Sunday night, Monday 04:57 and 05:00, and Friday 03:00: all right (also run by hand, outside the repo).
- No caller of the removed ranges is left, `sitemap.ts` included.
- Personal reasons: none can reach the markup or the client props. The page keeps only the 19 listed codes; `taste.*`, `friends.*`, `distance.minutes`, a missing code and an unknown code are dropped on the server. A code that is not a string makes the page show its failed state.
- Source and booking links go through `safeHttpUrl`. A card with no source is not shown.
- Bad `when`, `date`, `kinds` and `view` values fall back safely. The empty, failed and "Today's daytime is over" states are right. No bad HTML nesting found.
- Rules: the fixture is made up (example.com links, "Test" and "Made-up" names), no lockfile or dependency change, all 35 files are in the build's list, and the builder's commits carry no credit line.

## Tests run (each through the heavy-test gate, in `timeout 900`)

- `pnpm install --frozen-lockfile`: installed; ended with "Ignored build scripts" (expected).
- Build of ui-web, geo, fixtures and payments: done.
- `vitest run -c "app/(consumer)/explore/vitest.config.ts"`: `Test Files  3 passed (3)`, `Tests  114 passed (114)`.
- `vitest run -c "app/(consumer)/events/vitest.config.ts"`: `Test Files  1 passed (1)`, `Tests  7 passed (7)`.
- `vitest run src/consumer/test/windows.test.ts src/consumer/test/lib.test.ts`: `Test Files  2 passed (2)`, `Tests  39 passed (39)`.
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no output).
- Not run: repo-wide suites, database tests, any GitHub Action, a real browser.

## Limits of this review

- I did not open the page in a browser. Sizes, the sheet and the map were read in code and tests only.
- The kit itself was not reviewed, as the brief says. Two kit matters the builder already lists stay open: the dead switch in the why sheet (finding 3) and the kit's words for This weekend ("to Sunday midnight", where the shared window ends Monday 05:00).

## Founder said

Nothing. Nilay did not type in this session.
