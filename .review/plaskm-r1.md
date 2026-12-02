Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] apps/mobile/src/features/ask/maestro/f06-ask-and-chat.yaml:75 The phone flow's voice steps still wait for `mic-consent` and `voice-hold`, which no longer exist, so f06 fails at the voice step (header lines 6-10 also describe the old flow). Fix: tap "Ask by voice", assert text "Voice is coming soon", tap "Type instead"; update the header.
2. [minor] apps/mobile/src/features/ask/dev/walk.mjs:90 The web screen walk, step 7, waits for `mic-consent` and holds `voice-hold`; it will time out. Fix: same as 1, with one screenshot of the coming-soon sheet.
3. [minor] apps/mobile/src/features/ask/README.md:22 The README (also :50) still says the microphone button asks C-MIC and records. Fix: say voice shows "Voice is coming soon" and records nothing until a free on-device speech-to-text module is added; C-MIC words kept for that day.
4. [low] apps/mobile/src/features/ask/voice/speechToText.ts:51 `ON_DEVICE_SPEECH_TO_TEXT` reads like a switch, but only a test reads it; setting it to true changes nothing in the app. Fix: have the sheet import it (still coming soon when false), or rename it to say it is a record checked by the test.
5. [low] apps/mobile/src/features/ask/AskScreen.tsx:45 The screen still creates the recorder, loads the C-MIC answer (:82), waits for it before showing the sheet (:269), keeps `onNote`/`onConsent` wiring and a voice retry (:180). All of it is dead now and was off limits for this part. Fix: drop it when AskScreen may change.
Tests: pass
Verdict: minors only
