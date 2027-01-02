import { useWindowDimensions, View } from "react-native";
import { Button, Surface, Text, space } from "@/src/ui";
import { C_AI } from "../aiConsent";

/** From twice the letters on an answer has the whole row of the smallest phone. More room than that would stand out of the
 * card; the words take a second line instead. */
const MOST_LETTERS = 2;

/**
 * The C-AI ask on the pages with Tilly: the agreed title and text, whole and open, then the two answers. No words of our
 * own stand here, and none of the agreed ones wait behind a tap: the version that is kept with the answer is the version
 * of the text in view (docs/legal/07 rule 8). Yes and No are the same button in the same size (rule 3): with large
 * letters they stand under each other before one of them takes a second line.
 */
export function AiAsk({ busy, onAnswer }: { busy?: boolean; onAnswer: (yes: boolean) => void }) {
  const { fontScale } = useWindowDimensions();
  return (
    <Surface style={{ padding: space[4], gap: space[3] }} testID={`ask-${C_AI.type}`}>
      <Text variant="title-3" heading>{C_AI.title}</Text>
      <Text variant="body" color="text-2">{C_AI.body}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {([[true, C_AI.yes, "yes"], [false, C_AI.no, "no"]] as const).map(([yes, words, id]) => (
          <View key={id} style={{ flexGrow: 1, flexBasis: 0, minWidth: space[16] * 2 * Math.min(fontScale, MOST_LETTERS) }}>
            <Button kind="tinted" size="sm" full disabled={busy} onPress={() => onAnswer(yes)} testID={`ask-${C_AI.type}-${id}`}>{words}</Button>
          </View>
        ))}
      </View>
    </Surface>
  );
}
