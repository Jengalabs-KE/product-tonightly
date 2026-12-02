# Hand-over: plask-chk2 (targeted check after round 2)

Status: finished
Model and effort: opus, high

What I did: a targeted check of the 3 round 2 majors (.review/plask-r2.md) against the fix diff f4a3f5a..82e16d7 (part fix2b). The report is in .review/plask-c2.md.

Result: Fixed 1, Still open 2. Nilay should be told: the targeted check leaves 2 majors open (decision 144).
- Major 1 (route skips askLevel1): open. stream.ts now calls askLevel1, and a no-key route test was added, but it was never run. The change also sends every Ask in the existing route suite (ask.test.ts) down the rules route, because the test runtime has no model host. From reading the code, about 6 to 8 of those tests (:35, :73, :117, :127, :135, :162, :172, :210) expect the model parse or level 2 and should now fail. This is a prediction from the code, not a run.
- Major 2 (database suites and API typecheck not run): open. There is no Docker daemon in this cloud container. It has to run on jenga-cloud through the heavy gate.
- Major 3 ("outside of town", "nje ya town"): fixed, with a test. A probe of 15 phrasings is in the report. "out-of-town", "outta town" and "far from town" still parse as CBD; that is a minor leftover.

Tests run here:
- services/agents `npx vitest run`: Test Files 16 passed (16), Tests 402 passed (402).
- A probe of ruleParse and ruleTopic on 24 Asks (scratch file, not committed).
- apps/api `npx tsc --noEmit` after a partial pnpm install: 61 errors, all from workspace packages that are not installed. None is in stream.ts, level1.ts or level1-route.test.ts. This is not a clean typecheck.
- The API Ask database tests did not run (no Docker daemon).

Files changed: .review/plask-c2.md, .handover/plask-chk2.md. I fixed nothing (report only).

Next: run a fix part with stream.ts, test/helpers.ts and test/ask.test.ts on its list. It switches the model host on in the tests that need the paid path. Then, on the server, run the whole Ask database suite and the API typecheck and paste the counts.

## Founder said
nothing
