/** Things to do on Explore: a short list, each opening its screen. Nothing when there are none. */
import { useRouter } from "expo-router";
import { View } from "react-native";
import { useApi } from "@/src/shell/Shell";
import { Pressable, Surface, Text, space } from "@/src/ui";
import { thingPrice } from "../../thing/words";
import { useOneError } from "../hub/oneError";
import { useAsync } from "../hub/useHub";
import { SectionHead } from "./Parts";

export function ThingsToDo() {
  const api = useApi();
  const router = useRouter();
  const data = useAsync("things-to-do", () => api.call("listActivities", { query: { city: "nairobi", limit: 6 } }));
  const things = data.data?.activities ?? [];
  // Never an error of its own; things in view do mean that not all of Explore failed.
  useOneError("things", things.length ? data : null);
  if (!things.length) return null;
  return (
    <View testID="things-to-do">
      <SectionHead title="Things to do" />
      <View style={{ paddingHorizontal: space.gutter, gap: space[2] }}>
        {things.map((a) => (
          <Pressable key={a.id} role="button" aria-label={a.title} onPress={() => router.push(`/thing/${a.id}` as never)} testID={`thing-${a.id}`}>
            <Surface flat style={{ padding: space[4], gap: space[1] }}>
              <Text variant="headline">{a.title}</Text>
              <Text variant="footnote" color="text-muted">{[a.kindName, a.areaName, thingPrice(a)].filter(Boolean).join(" · ")}</Text>
            </Surface>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
