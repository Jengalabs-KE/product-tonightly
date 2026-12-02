import { View } from "react-native";
import type { ConsentWords } from "./consents";
import { Button, Icon, Surface, Text, radius, space, useTheme, type IconName } from "./ui";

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
  const saved = answer && note?.ok !== false;
  return (
    <Surface style={{ padding: space[4], gap: space[3] }} testID={`consent-${words.type}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={22} fill color={c["primary-text"]} />
        </View>
        <Text variant="title-3" heading style={{ flex: 1 }}>{words.title}</Text>
      </View>
      <Text variant="body" color="text-2">{words.body}</Text>
      {answer === null ? (
        <View style={{ flexDirection: "row", gap: space[2], marginTop: space[1] }}>
          <View style={{ flex: 1 }}>
            <Button kind="tinted" size="sm" full disabled={busy} onPress={() => onAnswer(true)} testID={`consent-${words.type}-yes`}>{words.yes}</Button>
          </View>
          <View style={{ flex: 1 }}>
            <Button kind="tinted" size="sm" full disabled={busy} onPress={() => onAnswer(false)} testID={`consent-${words.type}-no`}>{words.no}</Button>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: space[2], alignItems: "center" }} accessible role="status">
          <Icon name={saved ? "check-circle" : "info"} size={18} fill color={saved ? c.success : c["text-muted"]} />
          <Text variant="footnote" color="text-2" style={{ flex: 1 }}>{note?.text ?? (answer || !words.ifNo ? "Saved. Change it any time in Settings." : words.ifNo)}</Text>
        </View>
      )}
    </Surface>
  );
}
