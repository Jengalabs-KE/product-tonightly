import { Button } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { space, useTheme } from "@/src/ui";

/**
 * A button on Explore that opens the full search at `/search`. It has a row of its own, so it covers no title, no
 * "See all" and no map card. On Explore's lists it is the first row and scrolls away with them.
 */
export function SearchEntry() {
  const router = useRouter();
  const c = useTheme().colors;
  return (
    <View testID="search-entry" style={{ alignItems: "flex-end", paddingHorizontal: space.gutter, paddingVertical: space[2], backgroundColor: c.bg }}>
      {/* The kit's button sets itself to the start of its box: a box of its own keeps it at the right. */}
      <View>
        <Button onPress={() => router.push("/search" as never)} testID="open-search">Search with filters</Button>
      </View>
    </View>
  );
}
