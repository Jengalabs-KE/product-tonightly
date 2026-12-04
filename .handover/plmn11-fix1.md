# plmn11-fix1 hand-over

Status: finished

Model: sonnet, effort: medium

## What I did

Ten minor findings from the model cost map reviews. Each was still true on `main`. Seven are fixed with tests. Two are fixed in part. One needs a change outside my file list.

1. **Discovery lines (finding 1): fixed.** `cost-map.ts` now has `DISCOVERY_READERS`: the local reader on rung c (500 pages a night, 300 seconds a page, no breaker, reason given) and the batch reader (S 300 and L 6,000 micro-dollars, breaker `discovery_extraction`). `PYTHON_NETWORK_FILES` lists the five Python files that open a connection. The test reads `extract.py` and `budget.py` and checks every number, finds any new `*Provider` class in the discovery code, and finds any new Python file that opens a connection.
2. **Numbers and rung a (finding 2): fixed.** `booking.read_reply` is now 510 input tokens, with a note that `requestSummary` has no length limit in `reply.ts`. `discovery.read_poster` has `imageTokens: 1600` and `maxModelCallUsd` counts it. The rung a header now says a tool on that rung may still carry a price a unit.
3. **WhatsApp patterns (finding 3): fixed.** Any name ending in `sender` with `.send(`, optional chaining or a line break. Any `*transport.request(` call, whatever the option order, literal or variable method. Any `new *FetchTransport*(` and any `FetchTransport as` alias.
4. **Lean command for a new service package (finding 4): not done.** It needs a change to `CLAUDE.md` rule 11 and the build brief template. Both are outside my list, and the finding says it is Nilay's call.
5. **Scan scope (finding 5): fixed for model and tool calls.** The scan now reads `apps/*/src`, `apps/*/app`, `packages/*/src`, and `.ts .tsx .js .jsx .mjs .cjs`. It no longer skips folders named `sets`, `fixtures`, `reports` or `recordings`. The cost map header is updated.
6. **Outbound pattern (finding 6): fixed in part.** Now found: `void fetch(u)`, `fetch(u).then(...)` at a line start, `const send = fetch`, a default argument `= fetch`, `require(`, dynamic `import(`, `node:http2`, and the common provider and HTTP libraries. Comments are stripped first. A method named `fetch` is not read as a call. This found five real outbound files in `apps/api` that the old pattern missed. All five are our own Supabase Storage and cost nothing per call, so they are now in `FREE_NETWORK_FILES` with reasons (`providers.ts`, `voice.ts`, `posters.ts`, `uploads.ts`, `whatsapp/adapters.ts`), plus `notify.ts` (hands `fetch` to the Expo push channel) and `http-cassette.ts` (the eval recorder).
7. **Helper scan (finding 7): fixed in part.** Helpers that call a helper in the same file are followed (`readReply` runs `readReplyByModel`). A same-named local function is no longer a false hit. A paid belt tool taken out with `const { web } = tools` is found.
8. **Costed methods (finding 8): fixed.** Every `Promise<Costed<` must sit in a method the map lists. A type alias, a class with no interface, a plain function or an indented interface now fails. `searchEvents` in the API catalog is listed in the new `FREE_COST_FUNCTIONS`.
9. **Call window (finding 9): fixed.** The window ends at the matching closing brace and skips quoted text. No closing brace found is a failure.
10. **Check script (finding 10): fixed in part.** `scripts/cost-map-check.mjs` now fails when the run did not start, or exits 0 without reporting passed tests. Moving it into the agents package is not done (see below).

## Files changed

- services/agents/src/guardrails/cost-map.ts
- services/agents/test/cost-map.test.ts
- scripts/cost-map-check.mjs
- .handover/plmn11-fix1.md

## Tests run

- `npx vitest run test/cost-map.test.ts` in `services/agents`: `Tests  54 passed (54)` (was 38).
- `node scripts/cost-map-check.mjs`: `Tests  54 passed (54)`.
- `npx tsc --noEmit` in `services/agents`: clean.
- `npx eslint` on the two changed agents files: clean.
- Not run: the five wiring tests in other packages (outside my list, and they call the script that passed).

## Self-check against "Done when"

- Every finding is fixed with its test, or named below: yes.
- No file outside the list changed: yes.
- Targeted tests and typecheck pass: yes.

## Known limits and what is left

- **Finding 4:** needs Nilay. Add the check to the lean command in `CLAUDE.md` rule 11 and the build brief template.
- **Finding 10 (move):** moving the script to `services/agents/scripts/` means editing the five wiring tests in `apps/api`, `services/whatsapp`, `services/notify` and others. Those are outside my list. A change only to the script still runs no test under the lean command; only the hardening above reduces the risk.
- **Finding 5, wiring:** the new folders (`apps/web`, `apps/admin`, `apps/mobile`, `apps/site`, `packages/*`) are scanned for model and tool calls only. They have no wiring test, so a change only there is checked by the agents package's own run, not the lean command. They are not checked for outbound network files, because client apps reach our own API by design (84 listings otherwise). Adding wiring tests there is a change to `apps/*/test` and `packages/*/test`, outside my list.
- **Finding 6, allow lists per file:** a second outbound call added to a listed file is still not seen. Counting calls per file needs a count in the map and a decision on the shape; not done.
- **Finding 7, across files:** a factory in another file that builds the pieces (`createTilly`) is not followed, on purpose: it would flag `apps/api` runtime for all five tasks. A helper in one file that wraps a helper in another file is not followed either.
- **Finding 2, `requestSummary`:** I noted the missing length limit but did not cap it, because that is `reply.ts`, outside my list.
- The image allowance (1,600 tokens) is a planning figure I chose, not a measured one.

## Blocked on

Nothing.

## Founder said

(nothing typed in this session)
