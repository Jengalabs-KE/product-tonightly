Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Copied fix2's agents fixes (findings 3-6); wired stream.ts to askLevel1 (finding 1); wrote the POST /ask route test (needs the database).
Files changed: apps/api/src/modules/ask/stream.ts, apps/api/src/modules/ask/test/level1-route.test.ts, services/agents/src/finder/rules.ts, services/agents/src/finder/level1.ts, services/agents/test/finder/level1.test.ts, .handover/plask-fix2b.md

| Finding | Change | Test |
|---|---|---|
| 1 major: route skips askLevel1 | stream.ts: `const { answer } = await askLevel1(rt, asker.user, text, {` plus import from "./level1" | test/level1-route.test.ts: no-key POST /ask cards are hub records (uuid refId, /places or /events link, checked date), model never called, no budget row; 11th visitor Ask says 10, not 20. NOT RUN here (needs Supabase): runs on the server at merge |
| 2 major: DB suites not run | cannot run in cloud (no Docker) | On jenga-cloud via the heavy gate: `cd apps/api && npx vitest run --config src/modules/ask/vitest.config.ts` and the API typecheck |
| 3 major: "outside of town", "nje ya town" = CBD | rules.ts areaFromText skips the town/mjini alias after out of, outside (of), away from, nje ya | agents test, 3 Asks with no CBD |
| 4 minor: "night" beats off-topic | level1.ts GOING_OUT_WORDS: night only as "night out" or "<jokes/quiz/...> night" | Ask table row off_topic |
| 5 minor: "party" tag beats refusal | ruleTopic refuses party + political/election | Ask table row off_topic |
| 6 minor: closest line names dropped card | verifyCards rebuilds "Closest on our list" from kept cards | agents test |
| 7 low: branch names | not code; orchestrator to use cloud/tonightly-<task> | none |

Tests run and result:
- `npx vitest run` in services/agents: pass. Test Files 16 passed (16), Tests 402 passed (402).
- agents `npx tsc --noEmit`: pass, no output. agents `npx eslint .`: pass, no output.
- apps/api `npx tsc --noEmit`: 21 errors before and after my change, all from missing workspace packages (@tonightly/huddle-engine, @tonightly/geo) in plans/ranking/ask suggest.ts; none from stream.ts or my test file. Needs a full install/build on the server to confirm clean.
- Ask database tests (31 plus the new 2) and API database suite: NOT RUN (no Docker in cloud). They run on the server at merge.
Self-check against the brief:
- Each blocker and major has a fix and a test: major 3 and 1 have fix plus test (1's test not run here); major 2 is a server run, listed above.
- No file outside the list changed: `git diff --stat` shows only the files listed.
- Hand-over says finished and is pushed.
Known limits:
- The new route test and stream.ts change are not run against the database here. Word lists for "night"/"party" can miss new phrasings.
- The route test counts budget_days rows with a plain select; if that table has a seeded row the check needs adjusting on the server.
What is left or risky: run the Ask database suite on the server after merge; the route test is the first thing to check.

## Founder said
nothing
