Status: finished
Model and effort I ran as: sonnet, high
What I did: Checked `apps/mobile/package.json`: no on-device speech-to-text module (only `expo-audio`, which records). So `VoiceSheet` now always shows "Voice is coming soon" with a "Type instead" button.
It asks no consent, asks the phone for no microphone permission, starts no recorder and never calls `onNote`, with `voice=1` after an earlier yes and with a recorder that says `available: true`. No dependency added.
I rewrote the voice block in `screen.test.tsx` and added `voice/__tests__/voiceSheet.test.tsx`.

Files changed:
- apps/mobile/src/features/ask/voice/VoiceSheet.tsx (rewritten; props unchanged, so AskScreen compiles as is)
- apps/mobile/src/features/ask/voice/speechToText.ts (new; one flag, `ON_DEVICE_SPEECH_TO_TEXT = false`, with the reason)
- apps/mobile/src/features/ask/voice/__tests__/voiceSheet.test.tsx (new)
- apps/mobile/src/features/ask/__tests__/screen.test.tsx (voice block rewritten; other tests untouched)
- .handover/plaskm-voice.md
`micConsent.ts`, `recorder*.ts`, `audioFormat.ts` untouched (C-MIC words kept; `ports.test.ts` still passes).

Wiring files touched: none

Tests run and result (in apps/mobile, after `pnpm install --frozen-lockfile` and building analytics, fixtures, huddle-engine and geo):
- `pnpm test`: pass. `Test Files  23 passed (23)` / `Tests  401 passed (401)`
- `pnpm typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no output
- `pnpm lint` (`eslint .`): pass, no output
Note: `pnpm install --frozen-lockfile` printed `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not approved) and exited 1 after it had installed everything. I did not approve builds; tests, typecheck and lint ran fine. This is how the container is set up, not something I changed.

Tests removed or changed in `screen.test.tsx` (describe renamed to "voice Ask: coming soon, records nothing"):
- REMOVED "asks C-MIC at first use only, before the phone's own pop-up" (consent, hold-to-talk and sent note no longer exist). Replaced by "the voice button shows 'Voice is coming soon': no consent prompt, no consent sent, nothing recorded".
- CHANGED "opened with voice=1 after an earlier yes, it goes straight to talking" → "...it still shows coming soon and does not touch the microphone".
- REMOVED "closing the sheet while the microphone starts lets go of it" (nothing ever starts). Replaced by "the sheet's own close button also lets go without recording".
- REMOVED "Type instead never triggers the phone's pop-up" (there is no consent card any more). Replaced by "'Type instead' closes the sheet and touches nothing".
- CHANGED "a build without the audio module offers typing" → "a build without the audio module shows the same coming-soon sheet" (test id is now `voice-coming-soon`, `voice-unavailable` is gone).
- REMOVED "the phone saying no shows how to turn it on" (the phone is never asked).
- ADDED "a recorder that says it is available (web and phone) is still never used".
- UNCHANGED: "a newer Ask stops the one still running, and the composer keeps working" (not about voice; it sat in the old describe, so it is now listed under the renamed one). All other describes untouched.
New file `voice/__tests__/voiceSheet.test.tsx` (10 tests): shows the words and the button; Type instead closes; spy recorder never used with consent null, yes, no, and `available` true or false; close and unmount never touch the recorder; renders nothing when closed; `package.json` has no speech/voice/transcription module and the flag is false (fails on purpose if one is added); the sheet's source has no fetch, `requestPermission`, `.start(`, `onNote(`, `onConsent(`, `getUserMedia` or `expo-audio`; C-MIC words still exported.

Self-check against the brief:
- Coming soon shown, "Type instead" closes it: `voiceSheet.test.tsx` ("shows 'Voice is coming soon'...", "Type instead closes it") and screen test "'Type instead' closes the sheet and touches nothing".
- Records nothing (`requestPermission`, `start`, `onNote` never called, even with an available recorder): spy recorder in `voiceSheet.test.tsx` (consent null/yes/no, available true/false) and the screen tests (`fake.asked`, `fake.started`, `fake.cancelled` all 0).
- `voice=1` after an earlier yes: screen test sets `tonightly.ask.mic.device = yes`, opens with `params.voice = "1"`, sees `voice-coming-soon`, mic untouched.
- No consent prompt, no consent sent: `mic-consent` absent and `/me/consents` has zero calls (signed-in screen test); `onConsent` not called (sheet test).
- No path from the voice button calls a speech service or sends audio: no turn appears, no "Voice note" turn, no `ask_submitted` event; the sheet source test finds no fetch or audio call; the `package.json` test finds no speech module.
- Hand-over says `Status: finished` and is pushed: done below.

Known limits:
- Where a free on-device module is added later, the sheet must be rebuilt (consent, permission, hold-to-talk are in git history, commit before this one); the flag alone does not switch it back.
- `AskScreen.tsx` still creates the recorder (`useRecorder()`), still loads the C-MIC answer and still passes the consent props. The recorder only records after `start()`, which nothing calls now. I could not change `AskScreen.tsx` (off limits).
- The "no network call" check reads the sheet's source text; it is a guard, not proof for the whole app.

What is left or risky (off-limits files that describe the old voice flow; I did not touch them):
- `apps/mobile/src/features/ask/maestro/f06-ask-and-chat.yaml`: the voice steps (tap "Ask by voice", answer the C-MIC card, hold `voice-hold`) must change to: tap "Ask by voice", assert text "Voice is coming soon", tap "Type instead".
- `apps/mobile/src/features/ask/dev/walk.mjs`: same, wherever it looks for `mic-consent`, `voice-hold` or `voice-unavailable`: use `voice-coming-soon` and "Type instead".
- `apps/mobile/src/features/ask/README.md`: the voice section should say voice is "coming soon" until a free on-device speech-to-text module is added; no consent or recording happens today.
- Optional, `AskScreen.tsx`: later, drop `useRecorder`, `mic`/`onConsent` and the `onNote` handler once the sheet's props can change. Not needed for this to work.
- The other branch `oracle/plask` does not touch `voice/`, so it should merge with this cleanly; I did not bring any of it in.

## Founder said
nothing
