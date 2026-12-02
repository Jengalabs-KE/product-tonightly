import { useRouter } from "expo-router";
import { View } from "react-native";
import { Screen } from "./Screen";
import { Button, Text, space } from "./ui";

export function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen testID="not-found">
      <View style={{ marginTop: space[16], gap: space[3], alignItems: "center" }}>
        <Text variant="title-2" heading style={{ textAlign: "center" }}>We couldn't find that page</Text>
        <Text variant="body" color="text-muted" style={{ textAlign: "center" }}>The link may be old, or the plan may have ended.</Text>
        <View style={{ marginTop: space[2] }}>
          <Button onPress={() => router.replace("/tonight")}>Go to Tonight</Button>
        </View>
      </View>
    </Screen>
  );
}
