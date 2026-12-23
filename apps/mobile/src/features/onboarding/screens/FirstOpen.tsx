import { radius, space, Text, useTheme } from "../../me/kit";
import { Pressable, themeColors } from "@/src/ui";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_NAME, PlansyWordmark } from "@/src/shell/brand";

/** The longest the first-open moment holds. The app is ready when this screen draws; a tap goes on sooner. */
export const FIRST_OPEN_MS = 600;

/** The first-open moment (prototype screen 01): Plansy wordmark (it carries the mark), "Tonight, sorted." Moves on by itself. */
export function FirstOpenScreen({ holdMs = FIRST_OPEN_MS }: { holdMs?: number }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const c = theme.colors;
  const dark = theme.name === "dark";
  useEffect(() => {
    const t = setTimeout(() => router.replace("/welcome"), holdMs);
    return () => clearTimeout(t);
  }, [router, holdMs]);
  return (
    <Pressable feedback="dim" style={{ flex: 1, backgroundColor: c.bg }} onPress={() => router.replace("/welcome")} aria-label={`${APP_NAME}. Tonight, sorted. Tap to start.`} role="button" testID="first-open">
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space[6], paddingBottom: space[16] }}>
        {/* The Plansy wordmark is drawn for dark backgrounds only, so in light it sits on a dark plate. */}
        <View style={{ padding: space[4], borderRadius: radius.lg, backgroundColor: dark ? "transparent" : themeColors.dark.bg }}>
          <PlansyWordmark height={46} />
        </View>
        <Text variant="body-lg" color="text-2">Tonight, sorted.</Text>
      </View>
      <Text variant="footnote" color="muted" style={{ textAlign: "center", paddingBottom: insets.bottom + space[8] }}>Nairobi</Text>
    </Pressable>
  );
}
