import { keptPlanPassed } from "@tonightly/contracts";
import { Button, radius, space, Text, useTheme } from "../../me/kit";
import { themeColors } from "@/src/ui";
import { PlansyWordmark } from "@/src/shell/brand";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { goOn } from "@/src/shell/arrival";
import { useSession, useShell } from "@/src/shell/Shell";
import { readPhoneSaves } from "../phoneKept";
import { onPhoneLine, readPhonePlans } from "../phonePlans";

/**
 * Prototype v3 `welcome` and `account-ask` (F4). Opened first: Create account, Sign in, or look
 * around with no account. Opened from inside the app (a tap that needs an account: start a plan,
 * write a Take, follow someone), the same screen asks plainly and "Not now" goes back to where the
 * person was. Every screen that sends a signed-out person to "/welcome" gets this, unchanged.
 */
export function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useTheme().colors;
  const { prefs, kv } = useShell();
  // Checked once, when the screen opens (it stays under the sign-in screens afterwards).
  const status = useSession().status;
  const [signedInAtOpen] = useState(() => status === "signedIn");
  const [asked] = useState(() => router.canGoBack());
  const [kept, setKept] = useState<[plans: number, saves: number] | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([readPhonePlans(kv), readPhoneSaves(kv)]).then(([p, sv]) => live && setKept([p.filter((x) => !keptPlanPassed(x, new Date())).length, sv.length]));
    return () => {
      live = false;
    };
  }, [kv]);

  if (signedInAtOpen) return <Redirect href="/tonight" />;

  // Until what is kept here has been read, the line keeps its room and says nothing: nothing below or above it moves.
  const keptLine = (kept && onPhoneLine(...kept)) ?? "Without an account, saves and plans stay on this phone and move over when you sign up.";

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID={asked ? "account-ask" : "welcome"}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        {/* The Plansy wordmark is drawn for dark backgrounds; the hero is a dark brand panel in both themes (v3 art goes here with pb1). */}
        <View style={{ justifyContent: "flex-end", backgroundColor: themeColors.dark.bg, minHeight: asked ? space[16] * 3 : space[16] * 5, paddingTop: insets.top + space[4], paddingHorizontal: space[6], paddingBottom: space[8] + radius.xl }}>
          <PlansyWordmark height={space[8]} />
          {asked ? null : (
            <>
              {/* One of the moments the brand's own letter is for (shell/AppTheme.tsx). Up to 1.6 times "Everyone's" stays whole at 320. */}
              <Text variant="display" heading maxScale={1.6} color="inherit" style={{ color: themeColors.dark.text, marginTop: space[4] }}>Everyone's in.</Text>
              <Text variant="body-lg" color="inherit" style={{ color: themeColors.dark["text-2"], marginTop: space[2] }}>What are we doing tonight? Find it, decide together, go.</Text>
            </>
          )}
        </View>
        <View style={{ flex: 1, backgroundColor: c.card, marginTop: -radius.xl, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space[6], paddingHorizontal: space[6], paddingBottom: insets.bottom + space[6] }}>
          {asked ? (
            <View style={{ marginBottom: space[5] }}>
              <Text variant="title-2" heading>Plan this with friends?</Text>
              <Text variant="body" color="text-2" style={{ marginTop: space[2] }}>Plans, votes, Takes and friends need an account. It takes a minute: your number and a code. What you saved on this phone comes with you.</Text>
            </View>
          ) : null}
          <View style={{ gap: space[2] }}>
            <Button full onPress={() => router.push("/phone")} testID="create-account">Create account</Button>
            <Button full variant="secondary" onPress={() => router.push("/sign-in")} testID="sign-in">Sign in</Button>
            {asked ? (
              <Button full variant="ghost" onPress={() => router.back()} testID="not-now">Not now</Button>
            ) : (
              <Button full variant="ghost" testID="look-around"
                onPress={async () => {
                  await prefs.markFirstOpenSeen();
                  await goOn({ kv, signedIn: false, toToday: () => router.replace("/tonight"), push: (p) => router.push(p as never) });
                }}>
                Look around first, no account
              </Button>
            )}
          </View>
          <Text variant="footnote" color="muted" style={{ textAlign: "center", marginTop: space[3], opacity: kept ? 1 : 0 }} testID="kept-line">{keptLine}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
