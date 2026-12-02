import { Button } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { PlansScreen } from "@/src/features/plan";

/** The Plan tab, plus a way into parties (host one, or see the ones you host or answered). */
export default function PlansTab() {
  const router = useRouter();
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <PlansScreen />
      </View>
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingVertical: 8, justifyContent: "center" }}>
        <Button variant="secondary" size="sm" icon="plus" onPress={() => router.push("/party/new" as never)} testID="host-a-party">Host a party</Button>
        <Button variant="ghost" size="sm" onPress={() => router.push("/parties" as never)} testID="your-parties">Your parties</Button>
      </View>
    </View>
  );
}
