Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: The Ask screen now uses liveTilly (`POST /ask` stream) by default; the fixture Tilly only runs with `EXPO_PUBLIC_TILLY=fixture` (tests, dev screen). Each failure has its own state (offline, cap reached, error, slow/cut), there is a "Tilly is thinking…" row before the first event, and "nothing found" shows the closest record without "My pick".
Files changed:
- apps/mobile/src/features/ask/model/useTilly.ts (live by default; 401 refresh passed to liveTilly)
- apps/mobile/src/features/ask/model/liveTilly.ts (typed `AskHttpError`, status 0 for no connection, one refresh-and-retry after 401, as the shared client does)
- apps/mobile/src/features/ask/model/errors.ts (new: `failureOf`, `FAIL_COPY`, `AskHttpError`)
- apps/mobile/src/features/ask/model/thread.ts (`failure` reason on a turn, `limited` action: HTTP 429 ends as the cap answer)
- apps/mobile/src/features/ask/AskScreen.tsx (maps each error to its state)
- apps/mobile/src/features/ask/components/TurnView.tsx (thinking row, state test ids, nothing-found layout)
- apps/mobile/src/features/ask/__tests__/liveAsk.test.tsx (new, 18 tests), __tests__/ports.test.ts (one test updated for the new default)
- .handover/plask-wire.md
Tests run and result (from apps/mobile; the workspace packages were built first with `pnpm run build` in analytics, fixtures, huddle-engine, geo because `turbo` does not run in this container, "Exec format error"):
- `pnpm test` (vitest run): pass. `Test Files  23 passed (23)`, `Tests  409 passed (409)` (391 before; 18 new)
- `pnpm typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors)
- `pnpm lint`: pass (`eslint .`, no output)
Self-check against the brief:
- "A text ask shows streamed cards from the route (mocked route)": `liveAsk.test.tsx` > "shows Tilly thinking, then streams cards as they arrive, then the answer". The mocked body is fed by hand: cards are on screen while the turn is still `turn-streaming`, a chunk cut mid-line shows nothing until it completes, then the answer ends the turn. It also checks the request: POST `${API_URL}/ask`, text, mode, channel, x-device-id.
- "Nothing found, cap reached, offline and error each show their own state": "nothing found: ..." and "nothing found with no close record" (`state-nothing-found`, no "My pick"); "cap reached (the answer says so)" and "cap reached (HTTP 429 ...)" (`state-cap-reached`, Browse buttons, bar says "No Asks left today"); "offline: the phone has no internet ..." and "offline: ... cannot connect" (`state-offline`); "error: the route sends an error line ...", "error: a 500 shows our plain line, never the server's text", "error: a stream that ends with no answer" (`state-error`; Try again asks again). Each test also asserts the other states are absent.
- "Tapping a card opens its place or event": "tapping a place opens its page; tapping an event opens the event" (`/place/<id>`, `/event/<id>`).
- "No paid service is called": "no paid service is called" > "every request goes to our own API, on the Ask routes only, and the made-up Tilly is not used" (every streaming-fetch URL is `${API_URL}/ask` or `/ask/quota`, global fetch never called, typed client makes no call, only accept/content-type/x-device-id headers, no key) and "the Ask carries no model, search or vendor setting" (body keys are exactly channel, conversationId, mode, text). Zero spend: nothing here adds a dependency, key or host.
- Extra: client tests for 401 refresh once (and not a loop), status 0 versus abort, `failureOf` mapping, reducer keeps the reason.
- "Your tests cover each line above" and "hand-over finished and pushed": names above.
Known limits:
- "Through the shared typed client": `packages/contracts` has no `askStream` route (a stream is not one JSON body, and that package is outside my file list), so the stream still uses `liveTilly` with `expo/fetch`, the shared API address, device id and the session's token refresh. The Ask routes are not in the typed route table yet.
- Not run on a phone or simulator (Mac check); the web walk script and screenshots under `dev/` were not re-run.
- The offline state is chosen from the phone's network flag or a request that never connects; a very slow network ends as "Tilly took too long" after 25 s.
- Voice and the fixture path are unchanged apart from the shared error mapping.
What is left or risky:
- `apps/mobile/src/features/ask/README.md` still says "waiting for B28's Ask routes" and "unset: live once contracts has askStream, else the fixture". It is outside my list; it needs one edit: unset now means live. `src/shell` and `packages/contracts` are untouched.
- Anyone running the web preview or flow F-6 without `EXPO_PUBLIC_TILLY=fixture` now gets the live route (the README's commands already set it).
- The oracle/plask API side (`stream.ts` calls `askLevel1`) was not changed or run here (no database in this session).
Blocked on (only if blocked): n/a

## Founder said
nothing
