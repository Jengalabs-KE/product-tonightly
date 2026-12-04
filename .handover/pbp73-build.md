Status: finished
Model and effort I ran as: sonnet, high
What I did: Named the five rungs (rules, parse cache, answer cache, model, live web; `none` for an Ask stopped before any reading) and added `rungOf`, `runOutcome` and `rungOfOutcome` in `answer.ts`. Added `countRungs` in `store.ts`: it counts finder runs per rung from `agent_runs` (`outcome` + `level_used`), grouped in the database.
Wrote a 100-Ask fixture run through the real finder (30 rules, 15 parse cache, 15 answer cache, 15 model, 15 live web, 10 stopped) with a unit test and a database test. No new column and no migration: the rung is already in the words `recordRun` writes to `outcome`, and nothing of the request is read or written.
Files changed: services/agents/src/finder/answer.ts; apps/api/src/modules/ask/store.ts; services/agents/test/rung.test.ts (new); services/agents/test/fixtures/rung-asks.ts (new); apps/api/test/ask-rungs.test.ts (new); .handover/pbp73-build.md
Wiring files touched: none
Tests run and result:
- `cd services/agents && npx vitest run test/rung.test.ts test/finder test/go-live.test.ts test/rules-share.test.ts`: pass. "Test Files 6 passed (6); Tests 204 passed (204)". (`test/rung.test.ts` alone: 14 passed.)
- `cd services/agents && npx tsc --noEmit`: pass, no output.
- `cd services/agents && npx eslint` on the three changed/new files: pass, no output.
- `cd apps/api && npx tsc --noEmit`: no error in `store.ts` or `test/ask-rungs.test.ts`. The package shows other errors (`suggest.ts`, `services/notify/...`) because workspace packages (`@tonightly/huddle-engine` and others) are not built or installed in this container; they are in files I did not touch.
- `cd apps/api && npx eslint src/modules/ask/store.ts test/ask-rungs.test.ts`: pass, no output.
- `apps/api/test/ask-rungs.test.ts` (database test): NOT RUN, needs the database. This container has no Docker daemon. It is written to run with `pnpm --filter @tonightly/api test:db` then `npx vitest run test/ask-rungs.test.ts` in `apps/api`, on the server. Not counted as passed.
Self-check against the brief:
- "100 fixture Asks give a count per rung in agent_runs": the fixture run builds exactly 100 Asks through the real finder and the unit test proves the rung read back from the stored outcome words equals the rung of the answer, and the counts are {rules 30, parse_cache 15, answer_cache 15, model 15, live_web 15, none 10} (run, passed). The same 100 written through `recordRun` into `agent_runs` and counted by `countRungs` is in `apps/api/test/ask-rungs.test.ts` (not run, needs the database).
- "a test proves no request text is stored": unit test checks the stored words match `kind[:cached]:parsedBy` and contain no word of the request (run, passed). The database test checks every column of the 100 rows (except `parsed_intent`, which keeps the existing structured parse) holds no word of the request, and `parsed_intent` never holds the whole sentence (not run, needs the database).
Known limits:
- The rung is derived from `outcome` and `level_used`, which `recordRun` (in `stream.ts`) already writes. `recordRun` builds the outcome string inline, not with `runOutcome`; `stream.ts` is outside my files. The format is the same today, and the unit test pins it, but nothing forces `recordRun` to keep it.
- One rung per Ask: the highest that did work this time (live web > model > answer cache > parse cache > rules). A saved answer after a model parse counts as `model`; a saved answer built at level 2 counts as `answer_cache` (no search ran this time). An Ask the model could not read (breaker or model down) counts as `rules`.
- The existing `ask_texts` table (redacted words of signed-in people, 90 days) is unchanged; the rung code does not read or write it.
What is left or risky:
- Suggested one-line change in `apps/api/src/modules/ask/stream.ts` (`recordRun`, line ~141): use `runOutcome(answer)` in place of the inline template, so the stored words and the reader share one definition. File is off limits for this part.
- A dashboard or the admin app can call `countRungs(deps, from, to?)`; nothing calls it yet (admin is another part).
- Seen while building the fixture: a model-parsed Ask "dim sum in Westlands" (recorded parse with tag "dim sum") fell back to the rules (`parsedBy: rules`) with live web on, where other tags did not. I did not chase it; I used other tags. May be worth a look by whoever owns the finder.
- Needs the server run of the database test before merge.

## Founder said
nothing
