import { GradientFill, Mark, Text } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_NAME, PlansyWordmark } from "@/src/shell/brand";

/** The first-open moment (prototype screen 01): mark, wordmark, "Tonight, sorted." Moves on by itself. */
export function FirstOpenScreen({ holdMs = 1600 }: { holdMs?: number }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const t = setTimeout(() => router.replace("/welcome"), holdMs);
    return () => clearTimeout(t);
  }, [router, holdMs]);
  return (
    <Pressable style={{ flex: 1 }} onPress={() => router.replace("/welcome")} aria-label={`${APP_NAME}. Tonight, sorted. Tap to start.`} role="button" testID="first-open">
      <GradientFill name="night" />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 26, paddingBottom: 80 }}>
        <Mark size={150} disc="#C7B4FF" discOpacity={0.24} label={null} />
        <PlansyWordmark height={46} />
        <Text variant="body-lg" color="inherit" style={{ color: "#E9E3FF", marginTop: -8 }}>Tonight, sorted.</Text>
      </View>
      <Text variant="caption" color="inherit" style={{ color: "#C7B4FF", textAlign: "center", paddingBottom: insets.bottom + 30 }}>Nairobi</Text>
    </Pressable>
  );
}
