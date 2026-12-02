Status: blocked
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed round 2 findings 3 (major), 4, 5, 6 (minors) in services/agents with tests that fail before and pass after.
Majors 1 and 2 are NOT done: finding 1 needs an edit to apps/api/src/modules/ask/stream.ts, which is not on this part's file list (the brief forbids it); finding 2 needs Docker and must run after that edit.
Files changed: services/agents/src/finder/rules.ts, services/agents/src/finder/level1.ts, services/agents/test/finder/level1.test.ts, .handover/plask-fix2.md

| Finding | Change | Test |
|---|---|---|
| 3 major: "outside of town", "nje ya town" = CBD | rules.ts `areaFromText`: skip the `town`/`mjini` alias after "out of", "outside (of)", "away from", "nje ya" | agents: '"outside of town" and "nje ya town" are not the city centre' (3 Asks, no CBD); failed before |
| 4 minor: "night" beats off-topic | level1.ts `GOING_OUT_WORDS`: "night" only as "night out" or "<jokes/quiz/poetry/...> night" | Ask table row "what is the weather friday night" -> off_topic; failed before; "jokes night tonight" still going out |
| 5 minor: "party" tag beats refusal | `ruleTopic`: only tag is "party" plus "political"/"election" and an off-topic match -> refuse | Ask table row "which political party won the election" -> off_topic; failed before |
| 6 minor: closest line names dropped card | `verifyCards` rebuilds "Closest on our list: ..." from kept cards (`closestRebuilt`) | agents: 'a kept closest card stays and a dropped one leaves the message'; failed before |
| 1 major: stream.ts not wired | NOT DONE (file not on my list) | none |
| 2 major: database suite | NOT RUN (no Docker here; must follow finding 1) | none |
| 7 low: branch names | not a code change; orchestrator to use cloud/tonightly-<task> names | none |

Tests run and result:
- `pnpm --filter @tonightly/agents test` (vitest run): pass. `Test Files 16 passed (16)`, `Tests 402 passed (402)`. Before the src change: 6 failed, 396 passed.
- agents typecheck (`npx tsc --noEmit`): pass, no output.
- agents lint (`npx eslint .`): pass, no output.
- NOT run: API typecheck, 31 Ask database tests, API database suite (no Docker; no API file changed by me).
Self-check against the brief:
- Each blocker and major has a fix and a test: no blockers. Major 3 fixed with test. Majors 1 and 2 are NOT fixed (see Blocked on).
- No file outside the list changed: only the four files above (git diff --stat).
- Hand-over pushed: yes, but Status is blocked because majors 1 and 2 are open.
Known limits:
- The "night" and "party" fixes are word lists; a new phrasing may still slip through.
- `closestRebuilt` keeps the original per-card text by position; if the message does not split into one piece per closest card it falls back to title and area.
What is left or risky:
- Finding 1: in apps/api/src/modules/ask/stream.ts (about line 188) replace `const answer = await rt.tilly.finder.ask(asker.user, text, {` with `const { answer } = await askLevel1(rt, asker.user, text, {` and add `import { askLevel1 } from "./level1";`. Then add a `POST /ask` route test with no model key (cards are hub records; a visitor's 11th Ask gets the 10-a-day line). Needs the database.
- Finding 2: after that, on jenga-cloud through the heavy gate: `cd apps/api && npx vitest run --config src/modules/ask/vitest.config.ts` plus the API typecheck; paste counts.
Blocked on: finding 1 needs stream.ts (outside the file list; I did not edit it, as the brief says), and finding 2 needs Docker/Supabase (`supabase_db_tonightly`), not in this cloud session.

## Founder said
nothing
