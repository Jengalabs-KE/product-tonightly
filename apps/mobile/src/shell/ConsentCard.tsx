import { Button, Icon, Text, useTheme, type IconName } from "@tonightly/ui-native";
import { View } from "react-native";
import type { ConsentWords } from "./consents";

/** One consent ask: title, the exact words, and Yes and No as equal buttons (docs/legal/07 rule 3). */
export function ConsentCard({ words, icon, answer, busy, onAnswer, note }: {
  words: ConsentWords;
  icon: IconName;
  answer: boolean | null;
  busy?: boolean;
  onAnswer: (yes: boolean) => void;
  /** Replaces the line shown after an answer; `ok: false` when the phone refused after a yes. */
  note?: { text: string; ok: boolean } | null;
}) {
  const c = useTheme().colors;
  return (
    <View style={{ padding: 18, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, gap: 10 }} testID={`consent-${words.type}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={24} weight="fill" color={c["primary-text"]} />
        </View>
        <Text variant="title-3" heading style={{ flex: 1 }}>{words.title}</Text>
      </View>
      <Text variant="body" color="text-2">{words.body}</Text>
      {answer === null ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
          <View style={{ flex: 1 }}>
            <Button variant="secondary" size="sm" full disabled={busy} onPress={() => onAnswer(true)} testID={`consent-${words.type}-yes`}>{words.yes}</Button>
          </View>
          <View style={{ flex: 1 }}>
            <Button variant="secondary" size="sm" full disabled={busy} onPress={() => onAnswer(false)} testID={`consent-${words.type}-no`}>{words.no}</Button>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }} accessible role="status">
          <Icon name={answer && note?.ok !== false ? "check-circle" : "info"} size={18} weight="fill" color={answer && note?.ok !== false ? c.success : c["text-muted"]} />
          <Text variant="caption" color="text-2" style={{ flex: 1 }}>{note?.text ?? (answer || !words.ifNo ? "Saved. Change it any time in Settings." : words.ifNo)}</Text>
        </View>
      )}
    </View>
  );
}
