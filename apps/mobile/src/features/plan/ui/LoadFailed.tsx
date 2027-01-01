/**
 * The list of plans could not be read (F19): the title says what happened, the body what is safe, then "Try again", the
 * page's main button. With no internet the shared "You're offline" stands instead.
 */
import { View } from "react-native";
import { useSafeLine } from "@/src/shell/Shell";
import { Button, Icon, Text, space, useTheme } from "@/src/ui";
import { PageError } from "./parts";

export function LoadFailed({ title, onRetry, offline }: { title: string; onRetry: () => void; offline: boolean }) {
  const c = useTheme().colors;
  const safe = useSafeLine();
  if (offline) return <View testID="load-failed"><PageError offline onRetry={onRetry} /></View>;
  return (
    <View testID="load-failed" style={{ alignItems: "center", gap: space[2], paddingVertical: space[6], paddingHorizontal: space[5] }}>
      <Icon name="warning-circle" size={36} fill color={c.error} />
      <View accessible role="alert" style={{ alignItems: "center", gap: space[2] }}>
        <Text variant="title-3" style={{ textAlign: "center" }}>{title}</Text>
        {safe ? <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{safe}</Text> : null}
      </View>
      <View style={{ marginTop: space[2] }}><Button size="sm" kind="filled" onPress={onRetry} testID="try-load-again">Try again</Button></View>
    </View>
  );
}
