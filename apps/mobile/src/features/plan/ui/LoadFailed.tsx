/**
 * A page that could not be read (F19): the title says what happened, the body what is safe, then "Try again". One
 * per page. With no internet the kit's "You're offline" stands instead. The plan, night, place and event pages.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import { isNetworkError } from "@/src/shell/api";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useSession } from "@/src/shell/Shell";
import { Button, ErrorState, Icon, Text, space, useTheme } from "@/src/ui";

export const SAFE = "Your votes and plans are safe.";

/** `offline`: what the reader already knows. Left out, it is worked out from `error`. */
export function LoadFailed({ title, onRetry, error, offline, testID = "load-failed", filled = true, children }: {
  title: string; onRetry: () => void; error?: unknown; offline?: boolean; testID?: string; /** False where the page keeps another main button. */ filled?: boolean; children?: ReactNode;
}) {
  const c = useTheme().colors;
  const noNet = useOffline();
  // A visitor has no votes or plans to be safe.
  const mine = useSession().status === "signedIn";
  if (offline ?? (noNet && isNetworkError(error))) return <View testID={testID}><ErrorState kind="network" onAction={onRetry} /></View>;
  return (
    <View testID={testID} style={{ alignItems: "center", gap: space[2], paddingVertical: space[6], paddingHorizontal: space[5] }}>
      <Icon name="warning-circle" size={36} fill color={c.error} />
      <View accessible role="alert" style={{ alignItems: "center", gap: space[2] }}>
        <Text variant="title-3" style={{ textAlign: "center" }}>{title}</Text>
        {mine ? <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{SAFE}</Text> : null}
      </View>
      <View style={{ marginTop: space[2] }}><Button size="sm" kind={filled ? "filled" : "tinted"} onPress={onRetry} testID="try-load-again">Try again</Button></View>
      {children}
    </View>
  );
}
