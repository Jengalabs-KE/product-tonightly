# Ask and Tilly chat (B15)

Status, 30 Nov 2026: **built and tested on the fixture Tilly; waiting for B28's Ask routes and the Mac
device check.** Branch `oracle/tonightly-m-ask`. The app is now called Plansy on every screen; code
names (`@tonightly/*`, `tonightly.*` keys) stay until the rename pass.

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
- **Voice:** the microphone button asks **C-MIC** first (exact words of `docs/legal/07`, with the new
  name), once, at first use only; "Type instead" never triggers the phone's pop-up. Then hold to talk
  (up to 60 s), or tap to start and tap again to send. Tilly shows what it heard as your question.
- **Posters, links and forwarded invites:** the "+" button (or `/ask?poster=1`). Choose a photo or
  paste a link or message; Tilly reads it (B31's submission routes), you check the name, day, time and
  venue, tick "I made this, or it's public", and send it to our team. Organisers get the C-POS
  question with equal buttons; anyone else gets the C-POS thank-you. Signed out: "Sign in to send it".
- **Caps and the budget breaker,** said plainly: "4 of 5 live web searches left today" (founder
  decision 18: 5 a day); after the 5th, "You have used today's live web searches, so these come from
  what we already know"; at 20 Asks, "You have reached today's limit of finder requests. Come back
  tomorrow, or browse the feeds" with Tonight and Explore buttons; with the company breaker on, "Live
  search is busy right now; here is what we already know."
- **When things fail:** off-topic and unsafe Asks get Tilly's fixed lines; a vague Ask gets one
  question with buttons; with Tilly down, "I can't answer right now. You can still search our places
  and events." with Try again and Search instead; a booking Ask never books ("To book, tap Plan this
  or open the place...", plan/03 G2).

## How it is built

| Part | File | Notes |
| --- | --- | --- |
| Screen | `AskScreen.tsx` | Route `/ask` (B12's `app/ask.tsx`). Params `q`, `chat=1`, `voice=1`, `poster=1`. |
| Shapes | `model/contract.ts` | Mirror of B04's `FinderAnswer`, `FinderOption`, `OptionAction`, plus the stream events. The proposal for `packages/contracts`. |
| Which Tilly | `model/useTilly.ts` | `EXPO_PUBLIC_TILLY=fixture|live`; unset: live once contracts has `askStream`, else the fixture. |
| Fixture Tilly | `model/fixtureTilly.ts`, `model/parse.ts`, `fixture/world.json` | B04's finder rules on the phone over a slim copy of `packages/fixtures` (297 places, 150 events, 8 posters; `fixture/build-world.mjs` rebuilds it). Hard limits filter before ranking (G3); cards are records (G1); live finds never Verified (G8); 20 Asks and 5 live searches a day per account, reset at midnight in Nairobi. |
| Live Tilly | `model/liveTilly.ts` | The proposed routes below, newline-delimited JSON over `expo/fetch` (streams on phones). |
| Conversation | `model/thread.ts` | A reducer: each Ask is a turn that fills in as its stream arrives. |
| Cards | `components/OptionCard.tsx`, `TurnView.tsx` | UI kit only: `Card`, `Illustration`, `Badge`, `TrustLabel`, `Freshness`, `SourceLine`, `TillyBubble`, `MyBubble`, `Chip`. |
| Voice | `voice/` | C-MIC words and record (`micConsent.ts`); recorder: MediaRecorder on the web, `expo-audio` on phones once it is a dependency (loaded as an optional module until then). |
| Posters | `poster/` | B31's `startPosterUpload` → PUT → `createSubmission` → `confirmSubmission`; the fixture reads `packages/fixtures` posters by file name. Picker: file input on the web, `expo-image-picker` on phones once it is a dependency (EXIF off). |
| Feedback | `components/FeedbackSheet.tsx` | Missing or wrong, with the card it is about; no personal details. |

Analytics (packages/analytics): `ask_submitted` (mode, run), `ask_results_shown` (run, count, level),
`ask_result_tapped` (run, position, label), `ask_clarified`, `ask_report_wrong`, `consent_given` /
`consent_declined` (type microphone). The Ask text is never an event property.

## Routes for B28 and B09 (proposed; add to `packages/contracts`)

| Name | Route | Body → answer |
| --- | --- | --- |
| `askStream` | `POST /ask` (public; caps by account, device and IP) | `{ text?, voicePath?, mode, conversationId, followUpOf?, channel: "app" }` → `application/x-ndjson`, one `AskStreamEvent` per line: `run` (runId, quota) → `heard` (voice only) → `understood` → `searching` (ours) → `options` (level 1) → `searching` (web) → `options` (level 2) → `answer` (the final `AskAnswer` and quota), or `error`. |
| `startVoiceUpload` | `POST /ask/voice-uploads` | `{ contentType, bytes, seconds ≤ 60 }` → `{ voicePath, uploadUrl, expiresAt }` (one-time, like posters). Delete the note once transcribed, 7 days at most (C-MIC). |
| `askFeedback` | `POST /ask/:runId/feedback` | `{ kind: "missing" | "wrong", refId?, note ≤ 300 }` → `{ ok: true }`. Missing → demand signals; wrong → verification queue. |
| `askQuota` | `GET /ask/quota` | → `{ asksLeft, asksPerDay: 20, liveLeft, livePerDay: 5 }` (founder decision 18). |

Fields added to B04's option shape: `category`, `subtitle`, `venueName` (for the illustration and the
meta line). Added to the answer: `searched`, `leftOut`, `followUps`. B04's `why` and `intro` must stay
built from record fields (G1); the fixture shows the style ("My pick: Sundowner Sky Deck in Karen,
about KSh 1,900 a head.").

## Run and check

```bash
pnpm --filter @tonightly/mobile test           # 55 Ask tests (model, ports, screen) among the app's tests
EXPO_PUBLIC_PREVIEW_BUILD=1 EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_API_URL=/api EXPO_PUBLIC_PRIVACY_URL=http://127.0.0.1:5184/privacy \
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

- Phones: recording needs `expo-audio`, choosing photos `expo-image-picker` (dependency requests);
  the purpose texts for the microphone and photos are B36's. Not run on a simulator (Mac check).
- B28 must build the routes above; until then the app runs on the fixture Tilly, which ships in the
  bundle (about 240 KB of made-up data): drop `fixture/world.json` from release builds then.
- "Tell me if one shows up" (alerts, V1) is not offered on "no results"; nothing would send it yet.
