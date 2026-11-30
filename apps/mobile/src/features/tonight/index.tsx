// Stub from B12. B13 owns this folder and replaces it with the real Tonight screen.
import { AskBar, EmptyState, Text } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { Screen } from "@/src/shell/Screen";

export function TonightScreen() {
  const router = useRouter();
  return (
    <Screen testID="tonight">
      <Text variant="overline" color="muted" style={{ marginTop: 10 }}>Tonight · Nairobi</Text>
      <Text variant="title-1" heading style={{ marginTop: 6 }}>What are we doing tonight?</Text>
      <View style={{ marginTop: 18 }}>
        <AskBar onOpen={() => router.push("/ask")} />
      </View>
      <View style={{ marginTop: 24 }}>
        <EmptyState kind="no-plans" onAction={() => router.push("/plans")} />
      </View>
    </Screen>
  );
}
