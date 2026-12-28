/** Choices that were not saved (data/choices.ts), said at the bottom of whatever page is open until the person taps OK. */
import { View } from "react-native";
import { readLost } from "./data/choices";
import { Button, Notice, space } from "./kit";

export function Lost({ lines }: { lines: readonly string[] }) {
  return (
    <View style={{ gap: space[2] }} testID="choices-lost">
      {lines.map((l) => <Notice key={l} tone="error">{l}</Notice>)}
      <Button size="sm" variant="secondary" onPress={readLost} testID="choices-read">OK</Button>
    </View>
  );
}
