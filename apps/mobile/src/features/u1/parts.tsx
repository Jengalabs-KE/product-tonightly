// PF21 (U1): the frame the phone's full-data screens share. Kit parts only.
import type { ArtName } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { ExampleData } from "@/src/features/explore/v3/ExampleData";
import { NotFoundScreen } from "@/src/shell/NotFound";
import { Screen } from "@/src/shell/Screen";
import { Button, LoadingState, NavBar, Text, space } from "@/src/ui";
import { isU1On } from "./data";

/** Not there at all unless the switch is on, like the web's /u1 pages. */
export function U1Gate({ children }: { children: ReactNode }) {
  return isU1On() ? <>{children}</> : <NotFoundScreen />;
}

export function U1Page({ title, testID, children }: { title: string; testID: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <View style={{ flex: 1 }}>
      <ExampleData />
      <View style={{ flex: 1 }}>
        <Screen testID={testID} padded={false}>
          <NavBar title={title} onBack={() => (router.canGoBack() ? router.back() : router.replace("/tonight"))} />
          <View style={{ gap: space[4], marginTop: space[3] }}>{children}</View>
        </Screen>
      </View>
    </View>
  );
}

export function U1Loading() {
  return <LoadingState label="Loading" />;
}

/** One thing to say and up to two ways on: errors, empty lists, paused trends. */
export function Say({ testID, title, body, action, onAction, second, onSecond, alert }: {
  testID: string; title: string; body?: string; action?: string; onAction?: () => void; second?: string; onSecond?: () => void; alert?: boolean;
}) {
  return (
    <View testID={testID} role={alert ? "alert" : undefined} style={{ paddingHorizontal: space.gutter, gap: space[2], alignItems: "flex-start" }}>
      <Text variant="title-3" heading>{title}</Text>
      {body ? <Text variant="body" color="text-2">{body}</Text> : null}
      {action && onAction ? <Button size="sm" onPress={onAction}>{action}</Button> : null}
      {second && onSecond ? <Button size="sm" kind="plain" onPress={onSecond}>{second}</Button> : null}
    </View>
  );
}

export const Gutter = ({ children }: { children: ReactNode }) => <View style={{ paddingHorizontal: space.gutter, gap: space[2] }}>{children}</View>;

/** The drawn art that stands in for a kind of place or event. */
export function artFor(kind: string): ArtName {
  const k = kind.toLowerCase();
  if (k.includes("rooftop")) return "rooftop";
  if (k.includes("choma")) return "nyama-choma";
  if (k.includes("garden")) return "garden";
  if (k.includes("music")) return "live-music";
  if (k.includes("cafe")) return "brunch";
  return "matatu-art";
}
