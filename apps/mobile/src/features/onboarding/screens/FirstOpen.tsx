import { space, Text } from "../../me/kit";
import { Pressable, themeColors } from "@/src/ui";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_NAME, PlansyWordmark } from "@/src/shell/brand";

/** The longest the first-open moment holds. The app is ready when this screen draws; a tap goes on sooner. */
export const FIRST_OPEN_MS = 600;

/** The first-open moment (prototype screen 01): Plansy wordmark (it carries the mark), "Everyone's in." Moves on by itself.
 * The same dark panel in light and dark, as the top of Welcome has: one goes over into the other. */
export function FirstOpenScreen({ holdMs = FIRST_OPEN_MS }: { holdMs?: number }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = themeColors.dark;
  useEffect(() => {
    const t = setTimeout(() => router.replace("/welcome"), holdMs);
    return () => clearTimeout(t);
  }, [router, holdMs]);
  return (
    <Pressable feedback="dim" style={{ flex: 1, backgroundColor: c.bg }} onPress={() => router.replace("/welcome")} aria-label={`${APP_NAME}. Everyone's in. Tap to start.`} role="button" testID="first-open">
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space[6], paddingBottom: space[16] }}>
        <PlansyWordmark height={46} />
        <Text variant="body-lg" color="inherit" style={{ color: c["text-2"] }}>Everyone's in.</Text>
      </View>
      <Text variant="footnote" color="inherit" style={{ color: c["text-muted"], textAlign: "center", paddingBottom: insets.bottom + space[8] }}>Nairobi</Text>
    </Pressable>
  );
}
