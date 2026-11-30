import { useTheme } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * A page: theme background, safe-area padding, scrolling body and an optional sticky bottom bar
 * (primary actions sit there at 52px, DESIGN-NOTES principle 8).
 */
export function Screen({ children, bottom, scroll = true, padded = true, style, testID }: {
  children: ReactNode;
  bottom?: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const c = useTheme().colors;
  const insets = useSafeAreaInsets();
  const body = [{ paddingHorizontal: padded ? 20 : 0, paddingTop: insets.top + 6, paddingBottom: bottom ? 24 : insets.bottom + 24 }, style];
  // iOS does not resize for the keyboard: lift the page so the sticky action stays above it.
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg }} testID={testID}>
      {scroll ? (
        <ScrollView contentContainerStyle={body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      ) : (
        <View style={[{ flex: 1 }, body]}>{children}</View>
      )}
      {bottom ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
          {bottom}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
