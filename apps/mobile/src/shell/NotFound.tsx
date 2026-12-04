<<<<<<< HEAD
=======
import { EmptyState, tokens } from "@tonightly/ui-native/v2";
>>>>>>> origin/main
import { useRouter } from "expo-router";
import { View } from "react-native";
import { Screen } from "./Screen";
import { Button, Text, space } from "./ui";

/** The not-found screen's words (FIX-SPEC pdes03). */
export const NOT_FOUND = { title: "We can't find that page.", body: "It may have moved or been removed.", action: "Go to Today" } as const;

export function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen testID="not-found">
<<<<<<< HEAD
      <View style={{ marginTop: space[16], gap: space[3], alignItems: "center" }}>
        <Text variant="title-2" heading style={{ textAlign: "center" }}>We couldn't find that page</Text>
        <Text variant="body" color="text-muted" style={{ textAlign: "center" }}>The link may be old, or the plan may have ended.</Text>
        <View style={{ marginTop: space[2] }}>
          <Button onPress={() => router.replace("/tonight")}>Go to Today</Button>
        </View>
=======
      <View style={{ marginTop: tokens.space[16] }}>
        <EmptyState icon="map-trifold" title={NOT_FOUND.title} body={NOT_FOUND.body} action={NOT_FOUND.action} onAction={() => router.replace("/tonight")} />
>>>>>>> origin/main
      </View>
    </Screen>
  );
}
