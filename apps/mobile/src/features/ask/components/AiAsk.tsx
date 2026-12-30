import { useState } from "react";
import { View } from "react-native";
import { Button, Icon, Surface, Text, space, useTheme, type IconName } from "@/src/ui";
import { C_AI } from "../aiConsent";

/**
 * The two main facts of C-AI v1 in two plain lines: who gets the question, and what never goes. Both are taken from
 * `C_AI.body`; if that text changes, these change with it (a test holds the names together).
 */
export const AI_FACTS: ReadonlyArray<{ icon: IconName; text: string }> = [
  { icon: "paper-plane-tilt", text: "Your question, with details like area, time, budget and group size, goes to an outside AI service: Groq, Cerebras or Google Gemini. Web search words go to Brave Search. They may keep what they get." },
  { icon: "lock-simple", text: "We don't send your name, phone number or contacts, so please leave personal details out of your question." },
];

/**
 * The C-AI ask on the pages with Tilly: the facts first, and "Read more" opens the full agreed words, unchanged, above
 * the same two buttons. Yes and No are the same button in the same size (docs/legal/07 rule 3).
 */
export function AiAsk({ busy, onAnswer }: { busy?: boolean; onAnswer: (yes: boolean) => void }) {
  const c = useTheme().colors;
  const [more, setMore] = useState(false);
  return (
    <Surface style={{ padding: space[4], gap: space[3] }} testID={`ask-${C_AI.type}`}>
      <Text variant="title-3" heading>{C_AI.title}</Text>
      {AI_FACTS.map((f) => (
        <View key={f.icon} style={{ flexDirection: "row", gap: space[3], alignItems: "flex-start" }}>
          <Icon name={f.icon} size={20} color={c["text-2"]} />
          <Text variant="body" style={{ flex: 1 }}>{f.text}</Text>
        </View>
      ))}
      {more ? <View testID="ask-ai-full"><Text variant="body" color="text-2">{C_AI.body}</Text></View> : null}
      <Button kind="plain" size="sm" onPress={() => setMore((m) => !m)} testID="ask-ai-more" label={more ? "Show less about Tilly" : "Read more about Tilly before you answer"}>{more ? "Show less" : "Read more"}</Button>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {([[true, C_AI.yes, "yes"], [false, C_AI.no, "no"]] as const).map(([yes, words, id]) => (
          <View key={id} style={{ flexGrow: 1, flexBasis: 0, minWidth: space[16] * 2 }}>
            <Button kind="tinted" size="sm" full disabled={busy} onPress={() => onAnswer(yes)} testID={`ask-${C_AI.type}-${id}`}>{words}</Button>
          </View>
        ))}
      </View>
    </Surface>
  );
}
