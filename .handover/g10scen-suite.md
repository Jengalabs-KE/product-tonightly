Status: finished
Model and effort I ran as: opus, medium

What I did: Built the G10 scenario suite in tests/scenarios: a harness, a fixed clock and made-up crews and places (packages/fixtures), and one test SC-1 to SC-45 for each row of plan/12 section 4.
Each row runs the merged engine v2 (G1) checks for that row now, plus a "plan walk" against the plan/12 1.3 transition table that checks the pass line (the plan ends in happened, cancelled or expired, with no timer left pending). The end-to-end part of each row is pending and names the workstreams it waits for.
The coverage table in tests/scenarios/README.md is built from the row catalogue, and a test fails if the two drift apart or drift from plan/12 section 4.

Files changed:
- packages/fixtures/src/scenarios.ts (new), packages/fixtures/src/index.ts (exports added), packages/fixtures/test/scenarios.test.ts (new)
- tests/scenarios/README.md, catalogue.test.ts, sc-01-10.test.ts, sc-11-20.test.ts, sc-21-30.test.ts, sc-31-45.test.ts, tsconfig.json
- tests/scenarios/harness/engine.ts, fixtures.ts, world.ts, walk.ts, rows.ts
- .handover/g10scen-suite.md

Tests run and result:
- pnpm install --frozen-lockfile: dependencies linked. pnpm reported "Ignored build scripts: esbuild, sharp" (approve-builds), and vitest and tsc ran fine after that.
- pnpm vitest run tests/scenarios: pass
    Test Files  5 passed (5)
          Tests  141 passed | 45 todo (186)
- pnpm vitest run (in packages/fixtures): pass, Tests  37 passed (37)
- pnpm vitest run (in tests, the existing unit tests): pass, Tests  23 passed (23)
- tsc -p tests/scenarios/tsconfig.json: exit 0. tsc --noEmit in packages/fixtures: exit 0. tsc --noEmit in tests: exit 0.
- eslint tests/scenarios and the changed fixtures files: exit 0.
- Not run: CI (rule 11) and database tests (none touched).

Self-check against the brief:
- "45 tests exist, one per row": `grep -c "^row(" tests/scenarios/sc-*.test.ts` gives 10+10+10+15 = 45. The verbose reporter lists 45 unique `SC-<n>:` names. catalogue.test.ts checks that rows 1 to 45 each appear exactly once, and that the outcomes match plan/12 section 4 word for word.
- "Each pending test names what it waits for": `pnpm vitest run tests/scenarios --reporter=verbose | grep -c "pending: waits for G"` gives 45. Each todo names its workstreams (G2 to G9, with B numbers). catalogue.test.ts checks that every name is a known workstream.
- "No product file changed": `git diff --stat 59b2c21..HEAD` shows only .handover/, packages/fixtures/ and tests/scenarios/, which are the files this brief lets me touch. No engine, app or service file changed.
- "Hand-over says Status: finished and is pushed": this file, pushed on claude/g10scen-suite-a1-vutc4q.
- Brief step 2: the harness has a fixed clock (Fri 5 Feb 2027, Nairobi) and the made-up crews are in packages/fixtures. Rows that need unmerged work run as pending with the workstream named. The coverage table in tests/scenarios/README.md gives row, test and status.

Known limits:
- The end-to-end part of all 45 rows is pending. Every row's "Who is told" column needs G3 (plan lifecycle API) or the booking side (G4, G7, G8), and none of those is merged. What passes today is the engine checks and the walk.
- The plan walk is an oracle copied from plan/12 1.3, not product code. It proves each scripted path is legal under the spec. It cannot prove the API behaves that way until a G3 driver replaces it. The walk API (go, arm, fire, cancel, end) was written so a driver can take the same steps.
- Shapes: engine checks cover A and D wherever they differ, and B and C in rows 3 and 44. Walks run on shape A unless the row is about another shape.
- The suite runs from the repo root, as the brief asked. tests/vitest.config.ts and tests/tsconfig.json are outside my files, so `pnpm test` in the tests package does not include tests/scenarios. A builder or merge seat can add "scenarios/**/*.test.ts" to that include if wanted.
- Findings for builders (no red tests; both are in the README):
  (1) low, G1: in Simple mode, "Just pick" with one pick reads "It was also leading, 1 picks.";
  (2) minor, G1 or G6: in row 6 the organiser's lone pick is not "shown as their pick". The engine's line is "Baobab Terrace won. 1 of 5 picked it."

What is left or risky: When each of G3, G4, G5, G7 and G8 merges, turn that row's it.todo into real steps through a driver for the API. Rows with no engine part (7, 13, 30, 34 to 37, 39, 43) are walk-only until then.

## Founder said
nothing
