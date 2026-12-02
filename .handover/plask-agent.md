Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Ask level 1 now reads an Ask with the finder's rules and answers from our own hub when no model host is on (nothing booked, no key), and uses the model on the same route when a host is on. Added the polite out-of-scope refusal, the "nothing on our list yet" answer with the closest real place, the hub-card check and the cap line.
Files changed:
- services/agents/src/finder/level1.ts (new: `ruleTopic`, `verifyCards`, `isHubCard`, `capMessage`, `NOTHING_YET`)
- services/agents/src/finder/router.ts (`AskOptions.rulesOnly`; off-topic read by rules; "closest" also for category-only Asks; "Nothing on our list yet for ..." message)
- services/agents/src/finder/rules.ts (Swahili and Sheng words, area nicknames such as Westi and town, Swahili weekdays and "jioni/asubuhi/mchana", "watu 6"; event tags no longer narrowed by a guessed category, which had made "jazz this weekend" and "comedy kesho" find nothing)
- services/agents/test/finder/level1.test.ts (new, 100 tests)
- apps/api/src/modules/ask/level1.ts (new: `askLevel1`, `level1Route`)
- apps/api/src/modules/ask/test/level1.test.ts (new, 10 tests, no database)
- .handover/plask-agent.md
Tests run and result:
- `pnpm --filter @tonightly/agents test`: pass. `Test Files 16 passed (16)`, `Tests 384 passed (384)` (284 before; 100 new)
- `pnpm --filter @tonightly/agents typecheck`: pass (no output after `tsc --noEmit`)
- `pnpm --filter @tonightly/agents lint`: pass (no output after `eslint .`)
- Level 1 API test, run without the database set-up (`vitest run` with a config that has no globalSetup, `src/modules/ask/test/level1*.test.ts`): `Tests 10 passed (10)`
- `pnpm --filter ./apps/api lint`: pass (no output). `pnpm --filter ./apps/api typecheck`: 21 errors, the same 21 on the base commit (missing `@tonightly/huddle-engine` and `@tonightly/geo` links, implicit any in plans/engine.ts); none in my files.
- NOT run: the 31 existing ask-module database tests and the API's database suite. This cloud session has no Docker (`docker ps` cannot reach a daemon), so `tonightly_b28` cannot be built. I did not edit `stream.ts`, `runtime.ts` or any other ask file, and the router changes keep the existing behaviour for the model path (the one visible change is the no-match wording, which no ask test asserts: I grepped for "couldn't find" and "Closest"). Please run `cd apps/api && npx vitest run --config src/modules/ask/vitest.config.ts` on the server.
Self-check against the brief:
- "No model key: 'rooftop for 6 tonight in Westlands' answers with cards from the hub": test `rooftop for 6 tonight in Westlands answers with cards from the hub, no model called, nothing spent` (agents) and `... answers with hub cards, with the model never called` (api). It returns pl_034 and pl_035, `parsedBy: rules`, `model.calls` is 0, cost 0.
- "Every card carries a hub id and its checked date; no card is made without a hub record": test group `every card is a hub record with its checked date` runs 37 asks and checks each card's id exists in the fixture hub, title and `checkedAt` match the record. `the card check` and the api test `a card with no hub record is never shown` feed fake cards (web find, empty id, no date, bad date) to `verifyCards`/`askLevel1`; all are dropped and the answer becomes the plain nothing-yet answer.
- "No match says so plainly and suggests a nearby option, never an invented place": tests under `nothing on our list yet`. 'sushi in Karen' gives "Nothing on our list yet for sushi in Karen. Closest on our list: Tokyo Tides (Westlands)." With no real near match ('vegan sushi in Karen') it says "Try another area or day" and names no place.
- "Out-of-scope ask gets the polite refusal": 5 asks (English, Swahili, Sheng) in the table plus 3 in the api test return `off_topic` with the existing polite line; model never called. A going-out word wins ('poetry night in Parklands' is not refused); vague asks ('hello') get the question back, not a refusal.
- "Free daily cap enforced, next ask gets the cap message (set clock)": agents test `the 21st Ask of the day gets the cap message, and tomorrow (Nairobi) it works again` (ManualClock: still capped at 11pm, open again after midnight Nairobi time); api tests for member (20) and visitor (10 plus "Sign in").
- "At least 27 of 30+ fixture asks return the expected cards": 42 Asks (21 English, 13 Swahili, 8 Sheng; 37 expect cards, 5 expect the refusal). Result: 42 of 42 pass (`Tests 100 passed (100)` for the file; the test `at least 27 of the Asks ... return the expected cards` asserts 27 or more and the per-ask tests each assert their own cards). I checked the tests bite: with the rule changes reverted, 11 of them fail.
- "Your tests cover each line above (names in the hand-over)": names given above.
- "Status: finished and pushed": yes (see git log on `claude/plask-agent-a1-hj2a5o`).
Known limits:
- The rules are keyword rules: a Swahili or Sheng Ask that uses words we have not listed returns a question back ("What are you in the mood for?") or a wider list (an area alone returns places of any kind). A model reads these better; the vocabulary is the built-in Nairobi list.
- Off-topic detection works only when the rules find nothing to search on, from a short list of patterns. A new kind of out-of-scope Ask is answered with the question back, not a refusal. A real going-out word always wins.
- "Hub record" is checked as: origin database, level 1, non-empty id (not `live:`), valid checked date. Whether the record is still live and open is checked just before sending by `stillShowable` in stream.ts, which already exists.
- The tests use the fixture hub (made-up venues). They do not run against the real database or B25's search.
- If a search key is set but no model, level 2 can still run (that is its own switch, not decided here).
What is left or risky:
- Wiring (not my files): `apps/api/src/modules/ask/stream.ts` line 188: replace `const answer = await rt.tilly.finder.ask(asker.user, text, { requestId: runId, previous, signal, onEvent: ... })` with `const { answer } = await askLevel1(rt, asker.user, text, { requestId: runId, previous, signal, onEvent: ... })` and `import { askLevel1 } from "./level1"`. Until then the stream still works as before: with no key it falls back to the rules by itself, but it books the classify estimate against the month and the breaker first, and says "answering from our listings only right now". `askLevel1` skips that booking, rewrites the cap line with the real cap, and re-checks the cards.
- `apps/api/src/modules/ask/README.md` should get a short "Level 1 with no key" paragraph and the test count (31 plus 10 plus the agents' 100). Not edited, as the file is outside my list.
- `services/agents/src/index.ts` could export `ruleTopic`, `verifyCards`, `capMessage` (level1.ts imports them by path for now).
- The ask module's own test config runs a database set-up before every file, so `level1.test.ts` also needs the database to start there, although it does not use it.
Blocked on (only if blocked): n/a

## Founder said
nothing
