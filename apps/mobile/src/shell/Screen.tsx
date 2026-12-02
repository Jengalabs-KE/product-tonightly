import { themeColors } from "@tonightly/ui-native/v2";
import { useTheme } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { space } from "./ui";

/**
 * A page: kit v2 page colour, safe-area padding, scrolling body and an optional sticky bottom bar
 * (the one filled button sits there). It reads the theme name from whichever theme provider the screen sits
 * in, so screens that are not on kit v2 yet still get the right page colour in light and dark.
 */
export function Screen({ children, bottom, scroll = true, padded = true, style, testID }: {
  children: ReactNode;
  bottom?: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const c = themeColors[useTheme().name];
  const insets = useSafeAreaInsets();
  const body = [{ paddingHorizontal: padded ? space.gutter : 0, paddingTop: insets.top + space[2], paddingBottom: bottom ? space[6] : insets.bottom + space[6] }, style];
  // iOS does not resize for the keyboard: lift the page so the sticky action stays above it.
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg }} testID={testID}>
      {scroll ? (
        <ScrollView contentContainerStyle={body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      ) : (
        <View style={[{ flex: 1 }, body]}>{children}</View>
      )}
      {bottom ? (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space[3], paddingBottom: insets.bottom + space[3], backgroundColor: c.bg, borderTopWidth: 0.5, borderTopColor: c.hair }}>
          {bottom}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
