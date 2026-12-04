import { View } from "react-native";
import { Button, Notice, Sheet, space } from "@/src/shell/ui";
import type { VoiceNote } from "../model/contract";
import type { MicAnswer } from "./micConsent";
import type { Recorder } from "./recorder.types";

/**
 * Voice Ask, for now: "Voice is coming soon".
 *
 * `expo-audio` records sound but does not turn speech into words, and no free on-device
 * speech-to-text module is in the app (see `speechToText.ts`). Sending audio to a paid
 * speech service is not allowed (zero spend, 2 Dec). So this sheet records nothing:
 * it asks no microphone consent, asks the phone for no microphone permission, starts no
 * recorder and never calls `onNote`. That holds even when `/ask?voice=1` opens it after an
 * earlier yes, and when the recorder says `available: true` (web and phone).
 *
 * The props stay as they were so `AskScreen` compiles unchanged; the sheet reads none of
 * them except `open` and `onClose`. When a free on-device module is added, set
 * `ON_DEVICE_SPEECH_TO_TEXT` (`speechToText.ts`) and bring the consent, permission and hold-to-talk steps back
 * (they are in git history, and C-MIC in `micConsent.ts` is kept for that day).
 */
type Props = {
  open: boolean;
  onClose: () => void;
  recorder: Recorder;
  consent: MicAnswer;
  onConsent: (yes: boolean) => Promise<void>;
  onNote: (note: VoiceNote) => void;
};

/** Mounted only while open, so every opening starts from the same sheet. */
export function VoiceSheet({ open, onClose }: Props) {
  if (!open) return null;
  return (
    <Sheet open title="Ask by voice" onClose={onClose}>
      <View style={{ gap: space[3], padding: space.gutter }} testID="voice-coming-soon">
        <Notice tone="plain" icon="info">Voice is coming soon. Type your Ask instead.</Notice>
        <Button kind="tinted" onPress={onClose}>Type instead</Button>
      </View>
    </Sheet>
  );
}
