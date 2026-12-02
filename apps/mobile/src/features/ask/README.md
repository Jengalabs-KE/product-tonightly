# Ask and Tilly chat (B15)

Status, 2 Dec 2026 (plask-mobile): **the screen talks to the real Ask route by default** (`POST /ask` of
`apps/api`, B28), streams the cards as they arrive, and shows every state: thinking, answer, nothing
found, cap reached, offline, error. **Voice is off:** the button says "Voice is coming soon" (see
Voice below). The fixture Tilly stays for tests, flow F-6 and screenshots, and is used only when
`EXPO_PUBLIC_TILLY=fixture` is set. Still to do on the Mac: the device check. The app is now called
Plansy on every screen; code names (`@tonightly/*`, `tonightly.*` keys) stay until the rename pass.

## What a person can do

- **Ask for anything** from the Ask bar (`/ask?q=...`) or the empty Ask screen (`/ask`): food, drinks,
  events, nights out, getaways. Tilly understands the Ask (chips: "Rooftop · 6 people · Friday ·
  Halal · Under KSh 2,000"), searches our records first and shows them at once, then, only if fewer
  than 3 good results came back, shows a **"Searching the web…"** row and adds live finds.
- **Results:** one pick first (big card: "My pick", trust label, why it fits, cautions, freshness,
  Plan this, Details, Save), then rows. Every card says **Verified, Found or Unconfirmed**; a live
  find is never Verified and links to its source ("Found on their Instagram · checked 26h ago").
  "Left out 17 places that don't serve halal." **"Wrong or missing? Tell us"** opens a short form.
  **"Start a plan with these 3"** hands our records to the Plan flow.
- **Follow-ups:** chips under the answer ("Cheaper", "Tomorrow instead", "In Westlands", "Something
  else") or typing turns the page into a **chat with Tilly** (prototype "Tilly chat"): your bubble,
  Tilly's answer with compact cards and buttons. `/ask?chat=1` opens the chat with starters ("Plan
  Friday with my crew", "Something new this weekend").
- **Voice:** not yet. The microphone button opens a small sheet that says **"Voice is coming soon"** and
  offers "Type instead". It records nothing, asks the phone for no permission, asks no C-MIC question
  and calls no route. Reason: the rule is no paid speech service (Nilay, 2 Dec 2026), and `apps/mobile`
  has no free on-device speech-to-text module (`expo-audio` records sound but does not turn it into
  words; the server's speech route uses a paid host). When a free on-device module is added, the
  recorder, the hold-to-talk sheet and the C-MIC question come back from git history (the commit
  before "voice says coming soon"); `voice/micConsent.ts` still holds the C-MIC words.
- **Posters, links and forwarded invites:** the "+" button (or `/ask?poster=1`). Choose a photo or
  paste a link or message; Tilly reads it (B31's submission routes), you check the name, day, time and
  venue, tick "I made this, or it's public", and send it to our team. Organisers get the C-POS
  question with equal buttons; anyone else gets the C-POS thank-you. Signed out: "Sign in to send it".
- **Caps and the budget breaker,** said plainly: "4 of 5 live web searches left today" (founder
  decision 18: 5 a day); after the 5th, "You have used today's live web searches, so these come from
  what we already know"; at 20 Asks, "You have reached today's limit of finder requests. Come back
  tomorrow, or browse the feeds" with Tonight and Explore buttons; with the company breaker on, "Live
  search is busy right now; here is what we already know."
- **The states of an Ask** (each has its own test id, used by the tests and the Mac walk):
  | State | Looks like | Test id |
  | --- | --- | --- |
  | Thinking | "Tilly is thinking…" before anything arrives | `state-thinking` |
  | Searching | "Searching our places and events…", then "Searching the web…"; cards appear as they stream | `searching-ours`, `searching-web` |
  | Answer | Tilly's intro, the cards, "Wrong or missing? Tell us" | `turn-done` |
  | Nothing found | The server's line ("Nothing on our list yet for ...") and the closest real places | `state-nothing` |
  | Cap reached | The daily cap's line, or "Too many tries. Try again in 20 seconds." for the per-minute limit (HTTP 429), with Browse tonight and Explore | `state-capped` |
  | Offline | "We can't reach Tilly right now. Check your connection and try again." with Try again | `state-offline` |
  | Error | The server's plain line, or "That didn't work on our side. Try again in a moment.", with Try again and Search instead | `state-error` |
  Off-topic and unsafe Asks get Tilly's fixed lines; a vague Ask gets one question with buttons; a
  booking Ask never books ("To book, tap Plan this or open the place...", plan/03 G2). A cut stream
  keeps the cards already shown, and says it could not finish.

## How it is built

| Part | File | Notes |
| --- | --- | --- |
| Screen | `AskScreen.tsx` | Route `/ask` (B12's `app/ask.tsx`). Params `q`, `chat=1`, `voice=1`, `poster=1`. |
| Shapes | `model/contract.ts` | Mirror of B04's `FinderAnswer`, `FinderOption`, `OptionAction`, plus the stream events. The proposal for `packages/contracts`. |
| Which Tilly | `model/useTilly.ts` | Live (the real route) unless `EXPO_PUBLIC_TILLY=fixture`. Never the made-up Tilly by accident. |
| Fixture Tilly | `model/fixtureTilly.ts`, `model/parse.ts`, `fixture/world.json` | B04's finder rules on the phone over a slim copy of `packages/fixtures` (297 places, 150 events, 8 posters; `fixture/build-world.mjs` rebuilds it). Hard limits filter before ranking (G3); cards are records (G1); live finds never Verified (G8); 20 Asks and 5 live searches a day per account, reset at midnight in Nairobi. |
| Live Tilly | `model/liveTilly.ts` | The real routes below, newline-delimited JSON over `expo/fetch` (streams on phones). Failures are thrown as `ApiCallError`, the shared typed client's error. |
| Why an Ask failed | `model/failure.ts` | `classify`: offline, capped (HTTP 429) or error; one set of plain sentences. |
| Conversation | `model/thread.ts` | A reducer: each Ask is a turn that fills in as its stream arrives. |
| Cards | `components/OptionCard.tsx`, `TurnView.tsx` | UI kit only: `Card`, `Illustration`, `Badge`, `TrustLabel`, `Freshness`, `SourceLine`, `TillyBubble`, `MyBubble`, `Chip`. |
| Voice | `voice/VoiceSheet.tsx` | "Voice is coming soon" (above). `micConsent.ts` keeps the C-MIC words for later. |
| Posters | `poster/` | B31's `startPosterUpload` → PUT → `createSubmission` → `confirmSubmission`; the fixture reads `packages/fixtures` posters by file name. Picker: file input on the web, `expo-image-picker` on phones once it is a dependency (EXIF off). |
| Feedback | `components/FeedbackSheet.tsx` | Missing or wrong, with the card it is about; no personal details. |

Analytics (packages/analytics): `ask_submitted` (mode, run), `ask_results_shown` (run, count, level),
`ask_result_tapped` (run, position, label), `ask_clarified`, `ask_report_wrong`, `consent_given` /
`consent_declined` (type microphone). The Ask text is never an event property.

## The routes it calls (apps/api `src/modules/ask`, B28)

| Name | Route | Body → answer |
| --- | --- | --- |
| `askStream` | `POST /ask` (public; caps by account, device and IP) | `{ text, mode: "text", conversationId, followUpOf?, channel: "app" }` → `application/x-ndjson`, one event per line: `run` (runId, quota) → `understood` → `searching` (ours) → `options` (level 1) → `searching` (web) → `options` (level 2) → `answer` (the final answer and quota), or `error`. |
| `askFeedback` | `POST /ask/:runId/feedback` | `{ kind: "missing" or "wrong", refId?, note ≤ 300 }` → `{ ok: true }`. |
| `askQuota` | `GET /ask/quota` | → `{ asksLeft, asksPerDay, liveLeft, livePerDay }`. |

Not called: `POST /ask/voice-uploads` and `voicePath` (they lead to a paid speech host; see Voice).

The routes are not in `packages/contracts` yet (the API lists them in its own route table), and `POST
/ask` answers with a stream, not one JSON body, so `liveTilly` makes these three calls itself with the
same headers as the typed client (access token, `x-device-id`) and throws the typed client's
`ApiCallError`. When contracts has them, quota and feedback can move to `client.call`; the stream
stays a streaming fetch. The answer is read as the real route builds it: `requestId` is accepted for
`runId`, and missing lists (`notes`, `followUps`) are filled in, so nothing is dropped.

## Run and check

```bash
pnpm --filter @tonightly/mobile test           # 70 Ask tests (model, failure, ports, fixture screen, live-route screen) among the app's tests
EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_API_URL=/api EXPO_PUBLIC_PRIVACY_URL=http://127.0.0.1:5184/privacy \
  npx expo export --platform web --output-dir dist                       # from apps/mobile
TEST_DB_NAME=tonightly_b15_test bash apps/api/scripts/test-db.sh         # own database, never the shared one
PREVIEW_PORT=5183 PREVIEW_DB=tonightly_b15_test pnpm --filter @tonightly/mobile preview
PREVIEW_URL=http://127.0.0.1:5183 NODE_PATH=../../node_modules node src/features/ask/dev/walk.mjs
```

The walk checks 11 things in light and dark at 393 × 852 and saves 19 screenshots per theme in
`dev/shots/` (empty, streaming, results, feedback, follow-up chat, off-topic, chat, voice consent,
ready, recording, voice answer, both caps, poster signed out, choose, review, sent).
Flow F-6 for the phone: `maestro/f06-ask-and-chat.yaml` (Mac, after the two requests in it).

## Not done here

- Voice (above): needs a free on-device speech-to-text module first.
- Phones: the purpose text for photos is B36's. Not run on a simulator (Mac check). The screenshots in
  `dev/shots/` and `walk.json` predate this change (the voice ones show the removed recording sheet):
  run the walk again on the Mac.
- The fixture Tilly (`fixture/world.json`, about 240 KB of made-up data) still ships in the bundle,
  because the Ask screen and the poster flow import it for `EXPO_PUBLIC_TILLY=fixture`. Drop it from
  release builds in the re-skin or release pass.
- Level 1 on the API without a model key (plask-agent's `askLevel1`) still needs its one-line wiring in
  `apps/api/src/modules/ask/stream.ts`; until then the stream says "answering from our listings only".
- "Tell me if one shows up" (alerts, V1) is not offered on "no results"; nothing would send it yet.
