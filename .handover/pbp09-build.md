Status: finished
Model and effort I ran as: mac build, high
What I did: Ran every distinct Ask in the eval sets on main (238 distinct of 445 listed) through the finder with the rules only (`rulesOnly`), scored each against the expected parse and typed limits, and wrote the report with the share by language and the misses.
The spy test shows 0 model calls, 0 outside tool calls, 0 fetch and 0 socket opens; a control shows the same spy does see a model call when rulesOnly is off.
Result: 80.7% read right overall (192 of 238). English 76.9%, Swahili 89.6%, Sheng 75.0%, Mixed 100.0%. Going-out Asks only: 87.4% (English 86.2%, Swahili 95.5%, Sheng 72.4%).
Files changed: services/agents/eval/suites/rules-share.ts (new); services/agents/test/rules-share.test.ts (new); services/agents/eval/reports/rules-share-2026-12-04.md (new); .handover/pbp09-build.md
Tests run and result:
- `pnpm --filter @tonightly/agents lint` (run as `pnpm lint` in services/agents): pass, no output after `eslint .`
- `pnpm typecheck`: pass, no output after `tsc --noEmit`
- `pnpm test`: pass. Test Files 19 passed (19); Tests 1629 passed (1629). Base before my change: 18 files, 1624 tests, all pass; lint and typecheck were green on the untouched base.
- Install: `pnpm install --frozen-lockfile --offline` installed everything, then exited non-zero only for "Ignored build scripts: esbuild, sharp" (a pnpm approval notice, not a missing package). Nothing was added.
Self-check against the brief:
- Report gives the share for English, Swahili and Sheng and lists the misses: the table in `eval/reports/rules-share-2026-12-04.md`; the test "gives a share for English, Swahili and Sheng..." checks the three rows and the miss table, and the last test fails if the committed report differs from what the code makes.
- A spy proves no model or network call: test "runs every distinct Ask..." asserts model spy calls 0, outside tool calls 0, fetch spy 0, socket spy 0, and parsedBy never "model" or "cache". The control test proves the spy counts a real model call when rulesOnly is off.
- Hand-over says Status: finished and is committed.
Known limits:
- The plan row says "1,060 finder cases on main". Main holds 445 Asks listed over 5 sets, 238 distinct texts (the same words in two sets count once). The 1,060 figure is not on main.
- Only 17 kinds of miss exist, so the "20 commonest misses" table lists all 17 (46 Asks missed). The report says so, and also lists every missed Ask.
- Language is the case's own label; 2 Asks labelled English but written in Swahili were counted as Swahili.
- The day is scored only when the Ask has a day or time word (7 Asks expect a day their words do not give).
- "Read right" is checked against the recorded expected parse, the same fields as the live parse scorer plus party size and typed limits. An off-topic Ask that the rules ask back about (instead of refusing) counts as a miss; 22 of the 46 missed Asks are this.
- The finder writes 21 "nothing found" demand records to the mock verification queue; that is our own data, reported on its own line, not a call out.
What is left or risky: nothing for this row. For pbp74: the weak spots are off-topic refusals (rules ask back), Sheng "Fri usiku" read as tonight, "Kihabeshi" (Ethiopian) and lunch not read, and a few vague event Asks answered as clarify.

## Founder said
nothing
