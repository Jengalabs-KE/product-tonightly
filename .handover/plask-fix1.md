Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed review findings 2, 3, 5, 6, 7, 8 with tests. Finding 1 (stream.ts wiring) and the database suite of finding 4 are not done: both are outside this part's file list or need Docker (see below).
Files changed:
- services/agents/src/finder/level1.ts, router.ts, rules.ts
- services/agents/test/finder/level1.test.ts
- apps/api/src/modules/ask/level1.ts
- apps/api/src/modules/ask/test/level1.test.ts
- .handover/plask-fix1.md

| Finding | Change | Test |
|---|---|---|
| 2 major: live finds dropped | `verifyCards(a, { allowLive })`; only level 1 cards must be hub records; `askLevel1` allows live cards on the model route only | api: "a live find on the model route is kept..."; agents: "a live find is kept on the model route and dropped on the rules route" |
| 3 major: "out of town" = CBD | `areaFromText` skips the `town` alias after "out of", "outside", "away from" | agents: '"out of town" is not the city centre' (3 Asks, plus "lunch in town" still CBD) |
| 5 minor: going-out words | `GOING_OUT_WORDS` (event, night, meetup, party, gig, concert, "menu at/of") checked before off-topic patterns | agents: "going-out words win over an off-topic pattern" (all 4 Asks from the review) |
| 6 minor: area beats refusal | `ruleTopic` no longer treats an area alone as going out; added hospital/clinic/pharmacy/doctor to the health pattern | agents: "an area alone does not beat an off-topic pattern" (3 Asks) plus 3 rows in the Ask table |
| 7 minor: level 2 on rules route | router skips level 2 when `rulesOnly`; header comment corrected | agents and api: "level 2 never runs on the rules route" (web on, no model: levelReached <= 1, cost 0) |
| 8 minor: intro count | `verifyCards` rewrites "Here are N picks" to the kept count | agents: "the intro follows the kept count" |
| 1 major: stream.ts not wired | NOT DONE (file not on my list; brief says list it under What is left) | none |
| 4 major: database suite | NOT RUN: no Docker here (`docker ps` cannot reach a daemon) | none |

Tests run and result:
- `pnpm --filter @tonightly/agents test`: pass. `Test Files 16 passed (16)`, `Tests 396 passed (396)`
- `pnpm --filter @tonightly/agents typecheck`: pass (`tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/agents lint`: pass (`eslint .`, no output)
- API level 1 test (vitest without the database set-up, `src/modules/ask/test/level1*.test.ts`): `Tests 12 passed (12)`
- `pnpm lint` in apps/api: pass (`eslint .`, no output). API typecheck not re-run (same 21 base errors in files I did not touch, per the first hand-over).
- NOT run: the 31 ask database tests and the API database suite.
Self-check against the brief:
- Each blocker and major has a fix and a test or quote: no blockers. Majors 2 and 3 fixed with tests. Major 1 and the database half of major 4 are open, for the reasons above.
- No file outside the list changed: only the files above changed (see git diff --stat).
- Hand-over says Status: finished and is pushed.
Known limits:
- `GOING_OUT_WORDS` is a short list; a going-out Ask with none of those words and no searchable field that also matches an off-topic pattern is still refused.
- The live-card allowance trusts the finder's own grounding on the model route; the check cannot tell a grounded live find from a made-up one there.
What is left or risky:
- Finding 1: in `apps/api/src/modules/ask/stream.ts` line 188, replace `const answer = await rt.tilly.finder.ask(asker.user, text, {...})` with `const { answer } = await askLevel1(rt, asker.user, text, {...})` and add `import { askLevel1 } from "./level1"`. Then add a `POST /ask` route test with no model key (needs the database). Without it the card check and the real cap line never reach a person.
- Finding 4: on jenga-cloud run `cd apps/api && npx vitest run --config src/modules/ask/vitest.config.ts` through the heavy gate and paste the counts.
- Router.ts no-results wording change from round 1 is still unchecked against the database tests.

## Founder said
nothing
