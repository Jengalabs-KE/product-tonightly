import { Gallery } from "@tonightly/ui-native";
import { Redirect } from "expo-router";
import { Screen } from "./Screen";

/** The UI kit gallery on a phone, for the Mac check (text size, VoiceOver, TalkBack). Dev builds only. */
export function DevKitScreen() {
  if (typeof __DEV__ === "undefined" || !__DEV__) return <Redirect href="/tonight" />;
  return (
    <Screen padded={false} scroll={false}>
      <Gallery />
    </Screen>
  );
}
