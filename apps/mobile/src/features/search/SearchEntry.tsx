import { Button } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { View } from "react-native";

/** A button on Explore that opens the full search at `/search`. */
export function SearchEntry() {
  const router = useRouter();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", right: 20, bottom: 24 }}>
      <Button onPress={() => router.push("/search" as never)} testID="open-search">Search with filters</Button>
    </View>
  );
}
