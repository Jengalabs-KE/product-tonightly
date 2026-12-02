import { Button, Mark, Notice, radius, space, TAP, Text, useTheme, Wordmark } from "../../me/kit";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession, useShell } from "@/src/shell/Shell";

/**
 * Welcome and sign in (prototype screen 02): phone number first, Apple and Google beside it,
 * and "Just look around first" for people who want to browse before signing up.
 */
export function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const c = theme.colors;
  const dark = theme.name === "dark";
  const { prefs } = useShell();
  const [notReady, setNotReady] = useState<string | null>(null);
  // Checked once, when the screen opens (it stays under the sign-in screens afterwards).
  const status = useSession().status;
  const [signedInAtOpen] = useState(() => status === "signedIn");

  // Apple and Google need the founder's developer accounts (plan/00 accounts #15) and their sign-in
  // screens (expo-apple-authentication, Google's flow), which come with those accounts. Until then
  // the buttons say so; SessionStore.signInWithIdToken is ready for the token they will return.
  const provider = (name: "Apple" | "Google") => {
    setNotReady(`${name} sign-in isn't switched on yet. Use your phone number for now.`);
  };

  if (signedInAtOpen) return <Redirect href="/tonight" />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID="welcome">
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + space[2] }}>
        <View style={{ alignItems: "center", paddingTop: space[6], paddingBottom: space[8] }}>
          <Mark size={space[16] + space[10]} label="Tonightly" />
          <View style={{ marginTop: space[4] }}>
            <Wordmark height={space[8]} dark={dark} />
          </View>
        </View>
        <View style={{ flex: 1, backgroundColor: c.card, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space[8], paddingHorizontal: space[6], paddingBottom: insets.bottom + space[6] }}>
          <Text variant="display" heading>Tonight, sorted.</Text>
          <Text variant="body-lg" color="text-2" style={{ marginTop: space[2] }}>Suggest a spot, vote with your crew, and we'll book it.</Text>
          <View style={{ gap: space[3], marginTop: space[6] }}>
            <Button full icon="device-mobile" onPress={() => router.push("/phone")} testID="continue-phone">Continue with phone number</Button>
            <View style={{ flexDirection: "row", gap: space[3] }}>
              {Platform.OS !== "android" ? (
                <View style={{ flex: 1 }}>
                  <Button variant="secondary" full onPress={() => provider("Apple")} label="Continue with Apple">Apple</Button>
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button variant="secondary" full onPress={() => provider("Google")} label="Continue with Google">Google</Button>
              </View>
            </View>
            {notReady ? <Notice tone="plain">{notReady}</Notice> : null}
            <Pressable role="link" hitSlop={space[2]} style={{ alignSelf: "center", minHeight: TAP, justifyContent: "center" }} testID="look-around"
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
