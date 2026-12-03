import { Button, Icon, Text, useTheme } from "@tonightly/ui-native";
import { View } from "react-native";
import type { AiWords } from "@/src/features/settings/consents";

/**
 * The C-AI ask: title, the exact words, Yes and No as equal buttons (docs/legal/07 rule 3). The same
 * look as Settings' ConsentAsk; a card of its own because ConsentAsk records through analytics, whose
 * consent list does not have `ai_chat` yet.
 */
export function AiConsentCard({ words, busy, onAnswer }: { words: AiWords; busy?: boolean; onAnswer: (yes: boolean) => void }) {
  const c = useTheme().colors;
  return (
    <View style={{ padding: 18, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, gap: 10 }} testID={`ask-${words.type}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
          <Icon name="sparkle" size={24} weight="fill" color={c["primary-text"]} />
        </View>
        <Text variant="title-3" heading style={{ flex: 1 }}>{words.title}</Text>
      </View>
      <Text variant="body" color="text-2">{words.body}</Text>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" size="sm" full disabled={busy} onPress={() => onAnswer(true)} testID={`ask-${words.type}-yes`}>{words.yes}</Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" size="sm" full disabled={busy} onPress={() => onAnswer(false)} testID={`ask-${words.type}-no`}>{words.no}</Button>
        </View>
      </View>
    </View>
  );
}
