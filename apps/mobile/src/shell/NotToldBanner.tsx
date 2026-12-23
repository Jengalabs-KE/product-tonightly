import { tokens } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { dismissNotTold, getNotTold, notToldText, subscribeNotTold } from "@/src/features/night/data/notTold";
import { Button } from "@/src/features/me/kit";
import { Notice, useTheme } from "@/src/ui";
import { useSession, useShell } from "./Shell";

/** What to say about an "I'm home" that did not reach the crew before the server ended the session, or null. */
export function useNotTold() {
  const n = useSyncExternalStore(subscribeNotTold, getNotTold, getNotTold);
  const s = useSession();
  return s.status === "loading" ? null : notToldText(n, s.status === "signedIn" ? s.user.id : null);
}

/** Above every screen, because the person may have left the night when it happened. `top`: the safe area it must clear. */
export function NotToldBanner({ top }: { top: number }) {
  const said = useNotTold();
  const { kv } = useShell();
  const signedOut = useSession().status === "signedOut";
  const router = useRouter();
  const c = useTheme().colors;
  const text = said?.text ?? null;
  // It appears by itself, and a phone's screen reader does not read a new line by itself.
  useEffect(() => {
    if (text && Platform.OS !== "web") AccessibilityInfo.announceForAccessibility?.(text);
  }, [text]);
  if (!said) return null;
  return (
    <View testID="not-told" style={{ paddingTop: top + tokens.space[2], paddingHorizontal: tokens.space.gutter, paddingBottom: tokens.space[2], gap: tokens.space[2], backgroundColor: c.bg }}>
      <Notice tone={said.tone}>{said.text}</Notice>
      <View style={{ flexDirection: "row", gap: tokens.space[2] }}>
        {signedOut ? <Button size="sm" onPress={() => router.push("/welcome")} testID="not-told-sign-in">Sign in</Button> : null}
        <Button size="sm" variant="secondary" onPress={() => void dismissNotTold(kv)} testID="not-told-ok">Got it</Button>
      </View>
    </View>
  );
}
