import { Button, Notice, Sheet } from "@tonightly/ui-native";
import { View } from "react-native";

/** What the voice button says while there is no free speech-to-text on the phone. */
export const VOICE_SOON = "Voice is coming soon";

/**
 * The microphone button, for now. It records nothing, asks for no permission and sends nothing:
 * the phone has no free on-device speech-to-text module as a dependency yet (apps/mobile has
 * `expo-audio`, which records but does not turn speech into words), and a spoken Ask would need a
 * paid speech service on our side. The rule (Nilay, 2 Dec 2026): no paid service, so the button says
 * "Voice is coming soon" and points to typing.
 *
 * The recorder, the hold-to-talk sheet and the voice upload were removed with this change; they are
 * in git history (the commit before this one) for the day a free on-device module is added. Then
 * the C-MIC question (`micConsent.ts`) comes back in front of the first recording.
 */
export function VoiceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} title="Ask by voice" onClose={onClose}>
      <View style={{ gap: 12 }} testID="voice-soon">
        <Notice tone="plain" icon="microphone">{`${VOICE_SOON}. Type your Ask for now, and Tilly answers the same way.`}</Notice>
        <Button variant="secondary" onPress={onClose} testID="voice-type-instead">Type instead</Button>
      </View>
    </Sheet>
  );
}
