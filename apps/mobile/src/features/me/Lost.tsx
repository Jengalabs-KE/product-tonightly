/** Choices that were not saved (data/choices.ts), said at the bottom of whatever page is open until the person taps OK. */
import { View } from "react-native";
import { useTheme } from "@tonightly/ui-native/v2";
import { useTabBarInset } from "@/src/shell/frame";
import { readLost, useLost } from "./data/choices";
import { Button, Notice, space } from "./kit";

export function Lost({ lines }: { lines: readonly string[] }) {
  return (
    <View style={{ gap: space[2] }} testID="choices-lost">
      {lines.map((l) => <Notice key={l} tone="error">{l}</Notice>)}
      <Button size="sm" variant="secondary" onPress={readLost} testID="choices-read">OK</Button>
    </View>
  );
}

/** The same lines on a tab that draws its own frame (Today, Explore), above the floating tab bar. */
export function LostOnTab() {
  const lines = useLost();
  const c = useTheme().colors;
  const inset = useTabBarInset();
  if (!lines.length) return null;
  return (
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.gutter, paddingTop: space[3], paddingBottom: inset + space[3], backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
      <Lost lines={lines} />
    </View>
  );
}
