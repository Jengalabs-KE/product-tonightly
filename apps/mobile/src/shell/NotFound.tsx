import { Button, Text } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { Screen } from "./Screen";

export function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen testID="not-found">
      <View style={{ marginTop: 80, gap: 12, alignItems: "center" }}>
        <Text variant="title-2" heading style={{ textAlign: "center" }}>We couldn't find that page</Text>
        <Text variant="body" color="text-2" style={{ textAlign: "center" }}>The link may be old, or the plan may have ended.</Text>
        <Button size="sm" onPress={() => router.replace("/tonight")} style={{ alignSelf: "center", marginTop: 8 }}>Go to Tonight</Button>
      </View>
    </Screen>
  );
}
