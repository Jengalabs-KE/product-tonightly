# Hand-over: plask rev1 (review round 1)

Status: finished
Model and effort I ran as: opus (Opus 5.5), high
Reviewed: `oracle/plask` at c3c2963 against `main` at 3b27c1240 (7 files, +813 / -21). Part hand-over read: `.handover/plask-agent.md`.
Report: `.review/plask-r1.md`. 8 findings: 0 blockers, 4 majors, 4 minors. Verdict: fix needed.

## Was round 1 earned (decision 144 (6))
- Done when with a test per edge case: yes. The six lines quoted in the review brief each name a test, and the builder's hand-over names them.
- Full tests and lint pasted: partly. The agents package is complete (384 tests, typecheck, lint) and so is the new API test (10 tests). The Ask module's database suite (31 tests) and the API suite were not run because the cloud session had no Docker. Logged as major 4.
- Self-check and known limits: yes, both are in `.handover/plask-agent.md`.

## What I ran (this cloud session, no Docker)
- `pnpm install --frozen-lockfile`: it installed, then stopped on pnpm's ignored-build-scripts check (esbuild, sharp). This did not affect the tests.
- `pnpm --filter @tonightly/agents test`: `Test Files 16 passed (16)`, `Tests 384 passed (384)`.
- `pnpm --filter @tonightly/agents typecheck` and `lint`: pass, with no output.
- `apps/api`: `vitest run` on `src/modules/ask/test/level1*.test.ts`, with a temporary config that had no database set-up (the file was deleted afterwards): `Tests 10 passed (10)`.
- Not run: the Ask module's database suite and the full API suite (no Docker here). Run them on jenga-cloud: `cd apps/api && npx vitest run --config src/modules/ask/vitest.config.ts`.
- Attacks: I sent 28 edge-case Asks through the rules route and one Ask with live web on, using a temporary test file that I deleted afterwards. These produced findings 3, 5, 6 and 7. The other Asks behaved as the spec says. Swahili and Sheng mixes, "kesho usiku", "Westi" with "watu 4", made-up areas and unsafe Asks all worked.

## Done-when check
- With no key, "rooftop for 6 tonight in Westlands" gives hub cards: holds when `finder.ask` or `askLevel1` is called directly. The app's route does not call `askLevel1` (major 1).
- Every card carries a hub id and its checked date: holds. `verifyCards` checks the card's shape. Whether the record still exists is left to `stillShowable` in stream.ts.
- No match says so plainly, with a real nearby option: holds.
- Out-of-scope Asks get the polite refusal: holds for the fixture Asks. There are false refusals and missed refusals (minors 5 and 6).
- The daily cap is enforced and tested with a set clock: holds in the finder. The visitor test sets `requestsPerDay` to 10, so the real visitor cap in `AnonUsage` is not tested.
- At least 27 of 30+ fixture Asks pass: 42 of 42 pass, and the test asserts at least 27.
- Rules: no secrets, no hard-coded paths and no `main` changes. Commits are by "Jenga Labs" with Part-Token trailers.

## Founder said

(nothing)
