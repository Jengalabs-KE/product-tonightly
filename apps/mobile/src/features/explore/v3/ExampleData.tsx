/** The line above the v3 Explore while its places are made up. The store build never draws either (flag.ts). */
import { Text, tokens, useTheme } from "@tonightly/ui-native/v2";
import { useContext } from "react";
import { View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

export function ExampleData() {
  const c = useTheme().colors;
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return (
    <View testID="example-data" role="alert" style={{ backgroundColor: c.bg, paddingTop: top, paddingHorizontal: tokens.space.gutter, paddingBottom: tokens.space[2] }}>
      <Text variant="footnote" color="warning-text">Example data. These places, prices and numbers are made up.</Text>
    </View>
  );
}
