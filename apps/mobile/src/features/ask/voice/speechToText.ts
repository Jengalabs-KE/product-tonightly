/**
 * Is a free, on-device speech-to-text module a dependency of the app?
 *
 * No. `expo-audio` only records. Until a free on-device module (one that runs on the phone
 * and sends nothing to a paid service) is added to `apps/mobile/package.json`, this stays
 * `false` and the Ask voice button shows "Voice is coming soon".
 * `voice/__tests__/voiceSheet.test.tsx` checks `package.json` against this flag.
 */
export const ON_DEVICE_SPEECH_TO_TEXT = false;
