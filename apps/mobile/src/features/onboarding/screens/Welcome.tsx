import { Button, CrewArt, GradientFill, Notice, Text, useTheme } from "@tonightly/ui-native";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APPLE_SIGN_IN, GOOGLE_CLIENT_ID } from "@/src/shell/config";
import { useSession, useShell } from "@/src/shell/Shell";

/**
 * Welcome and sign in (prototype screen 02): phone number first, Apple and Google beside it,
 * and "Just look around first" for people who want to browse before signing up.
 */
export function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const { prefs, analytics } = useShell();
  const [notReady, setNotReady] = useState<string | null>(null);
  // Checked once, when the screen opens (it stays under the sign-in screens afterwards).
  const status = useSession().status;
  const [signedInAtOpen] = useState(() => status === "signedIn");

  const provider = (name: "Apple" | "Google", ready: boolean) => {
    // The buttons need the founder's Apple and Google developer accounts (plan/00 accounts #15).
    if (!ready) {
      setNotReady(`${name} sign-in isn't switched on yet. Use your phone number for now.`);
      return;
    }
    analytics.track("signup_started", { method: name === "Apple" ? "apple" : "google" });
  };

  if (signedInAtOpen) return <Redirect href="/tonight" />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="welcome">
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 470 }}>
        <GradientFill name="night" />
      </View>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 6 }}>
        <View style={{ alignItems: "center", paddingTop: 6 }}>
          <CrewArt width={353} label="A crew of friends under a rising moon" />
        </View>
        <View style={{ flex: 1, backgroundColor: c.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, marginTop: -6, paddingTop: 28, paddingHorizontal: 24, paddingBottom: insets.bottom + 24 }}>
          <Text variant="display" heading>Tonight, sorted.</Text>
          <Text variant="body-lg" color="text-2" style={{ marginTop: 8 }}>Suggest a spot, vote with your crew, and we'll book it.</Text>
          <View style={{ gap: 10, marginTop: 24 }}>
            <Button full icon="device-mobile" onPress={() => router.push("/phone")} testID="continue-phone">Continue with phone number</Button>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {Platform.OS !== "android" ? (
                <View style={{ flex: 1 }}>
                  <Button variant="ghost" full onPress={() => provider("Apple", APPLE_SIGN_IN)} label="Continue with Apple">Apple</Button>
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button variant="ghost" full onPress={() => provider("Google", GOOGLE_CLIENT_ID !== "")} label="Continue with Google">Google</Button>
              </View>
            </View>
            {notReady ? <Notice tone="plain">{notReady}</Notice> : null}
            <Pressable role="link" hitSlop={8} style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", marginTop: 2 }} testID="look-around"
              onPress={async () => {
                await prefs.markFirstOpenSeen();
                router.replace("/tonight");
              }}>
              <Text variant="label" color="primary">Just look around first</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
