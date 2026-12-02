Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: The Ask screen now uses the real `POST /ask` stream by default (the fixture Tilly only when `EXPO_PUBLIC_TILLY=fixture`), shows cards as they arrive, and has its own state for thinking, answer, nothing found, cap reached, offline and error. Failures are the typed client's `ApiCallError`. The voice button says "Voice is coming soon" and records and calls nothing (no free on-device speech-to-text module is a dependency).
Files changed (all under apps/mobile/src/features/ask/ plus this file):
- model/failure.ts (new: `classify` offline / capped / error, one set of plain sentences)
- model/liveTilly.ts (real routes only; `ApiCallError` for refused connection, HTTP 429, 5xx, non-JSON pages and a stream cut part-way; no voice upload, a voice Ask is refused before any call)
- model/useTilly.ts (live is the default; fixture only on purpose)
- model/thread.ts (`failure` on a turn, `capped` action, and a fix: a slow `GET /ask/quota` no longer overwrites the newer quota from the Ask's own stream)
- components/TurnView.tsx ("Tilly is thinking…" row, test ids `state-thinking`, `state-nothing`, `state-capped`, `state-offline`, `state-error`)
- AskScreen.tsx (failures through `classify`; 429 ends the turn on the cap-reached answer; no recorder, no C-MIC question)
- voice/VoiceSheet.tsx (now only "Voice is coming soon" + "Type instead"); voice/recorder.ts, recorder.web.ts, recorder.types.ts, audioFormat.ts removed; voice/micConsent.ts comment
- __tests__/liveAsk.test.tsx (new, 15 tests on the mocked real route), failure.test.ts (new, 3), model.test.ts (+2), ports.test.ts, screen.test.tsx (voice tests replaced)
- README.md, dev/walk.mjs, maestro/f06-ask-and-chat.yaml (voice steps now "coming soon")
Tests run and result:
- `pnpm install --frozen-lockfile`: ok (it prints "Ignored build scripts: esbuild, sharp"; nothing needed). The workspace packages had to be built first in this fresh container (`pnpm build` in packages analytics, fixtures, geo, huddle-engine); `dist` is not committed.
- `pnpm --filter @tonightly/mobile test`: pass. `Test Files  24 passed (24)`, `Tests  406 passed (406)` (391 before: 15 live-route + 3 failure + 2 model tests added, 5 old voice-recording tests replaced by 2 coming-soon tests, 1 voice-upload and 1 audio-format test replaced)
- `pnpm --filter @tonightly/mobile typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors)
- `pnpm --filter @tonightly/mobile lint`: pass (`eslint .`, no output)
- Base failures: none. NOT run: the Mac device check, the walk (`dev/walk.mjs`, needs the preview server and database), Maestro. I did not run the API: the route is mocked in the tests.
Self-check against the brief:
- "A text ask shows streamed cards from the real route (test with a mocked route)": `liveAsk.test.tsx` "sends the Ask to POST /ask, shows Thinking, then each card the moment it arrives". The fake `expo/fetch` hands out one event at a time; the test checks the two cards are on screen while the turn is still `turn-streaming`, before the answer is sent, then that the answer ends the turn. It also checks the request: URL `/ask`, `x-device-id`, `accept: application/x-ndjson`, body exactly `{text, mode:"text", conversationId, channel:"app"}`. Also "reads the real route's answer as it is built (requestId, no follow-up list)" and "a follow-up chip is sent ... with the run it refines". `EXPO_PUBLIC_TILLY` is unset in that file, so it also proves live is the default (`ports.test.ts` "the real route is the default").
- "Nothing found, cap reached, offline and error each show their own state (test each)": nothing found: "says so plainly and shows the closest real places" and "with no closest place" (`state-nothing`). Cap reached: "the daily cap (a rate_limited answer)..." and "the server's 'too many' (HTTP 429)..." (`state-capped`, "Too many tries. Try again in 20 seconds."). Offline: "a connection that fails is its own state, and Try again asks again" and "a connection that drops part-way keeps the cards already shown" (`state-offline`). Error: stream `error` event, HTTP 500 (server text and codes never shown), HTTP 502 HTML page, and "a stream that ends with no answer" (`state-error`). Each test also asserts the other states are absent. Thinking: first test (`state-thinking`). Reducer and `classify` tests: `model.test.ts`, `failure.test.ts`.
- "The voice button never calls a paid service (test)": `liveAsk.test.tsx` "opening it and typing instead makes no voice, upload or speech call at all" (the only calls are `GET /ask/quota` and `POST /ask`, none with voice/audio/speech in the URL or body, mode text); `screen.test.tsx` "says 'Voice is coming soon', records nothing, asks no permission and calls no route" (no API call, no consent saved, no `getUserMedia`); `ports.test.ts` "never uploads a voice note" (`liveTilly` refuses a voice Ask with zero fetch calls, so `POST /ask/voice-uploads` can never be reached).
- "Tapping a card opens its place or event page (test)": `liveAsk.test.tsx` "a place opens /place/<id> and an event opens /event/<id>" (router push checked, plus the `ask_result_tapped` analytics with run id and position). A card that arrived before a cut connection still opens ("drops part-way").
- "Your tests cover each line above (names in the hand-over)": names above.
- "The hand-over says Status: finished and is pushed": yes, after the last push of this branch.
Known limits:
- The brief's goal says voice "records and sends the words"; the brief's own rule overrides it: no on-device speech-to-text module is a dependency (`expo-audio` only records), so voice is "coming soon". The recorder, hold-to-talk sheet and C-MIC flow were removed, not hidden; restore them from commit ad998b2 (the parent of this work) when a free on-device module is added. This also changes what the README, walk and Maestro say; the old voice screenshots in `dev/shots/` are stale (rerun the walk on the Mac).
- "Through the shared typed client": the ask routes are not in `packages/contracts` (on `oracle/p1wire` too: the API lists them in its own route table, `askStreamRoutes`), and `POST /ask` streams, so `liveTilly` makes its three calls itself with the typed client's headers and throws its `ApiCallError`. Moving quota and feedback to `client.call` needs the routes added to contracts, which is outside my files.
- `oracle/p1wire` has no change to the Ask answer shape (its Ask changes are one export in `apps/api/src/modules/ask/index.ts`), so I read the contract from the API's `stream.ts` and plask-agent's `FinderAnswer` types; plask-agent's `askLevel1` is not wired into `apps/api/src/modules/ask/stream.ts` yet (its hand-over says so; that file is not mine). When it is, the "no model key" answers will arrive as the same `options` / `no_results` / `rate_limited` shapes, which the screen already shows.
- A stream `error` event shows the server's message as sent (the server's lines are fixed plain sentences); HTTP errors never show server text.
- The fixture Tilly's `world.json` (about 240 KB made-up data) still ships in the bundle (the poster flow and fixture mode import it). The re-skin or release pass should drop it.
- Not tried on a phone or in a browser against a running API; only in jsdom with the route mocked.
What is left or risky:
- Mac: run the walk and Maestro F-6 against the fixture build, and one real run against the API once plask-agent's wiring is merged (cards from the hub with no key).
- The offline state is decided from the failed call, not from the phone's network flag, so it only shows after an Ask is tried (the global offline banner already shows the flag).
- Decision for Nilay/orchestrator: if free on-device speech-to-text is wanted, a dependency (for example an Expo speech-recognition module) must be approved and added to `apps/mobile/package.json` first.
Blocked on (only if blocked): n/a

## Founder said
nothing
