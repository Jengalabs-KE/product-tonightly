import { HapticsProvider, ListRowSkeleton, MOTION, PhoneBottomProvider, useKeyboardRoom, useReducedMotion, useTheme } from "@tonightly/ui-native/v2";
import { useFonts } from "expo-font";
import * as Network from "expo-network";
import { Stack, usePathname, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLeaving } from "@/src/ui/motion";
import { LinesTargets, PagesTargets } from "@/src/ui/Steady";
import { Settle, TELLS_MS } from "@/src/ui/Settle";
import { sharedPhotoOn } from "@/src/ui/sharedPhoto";
import Figtree800 from "../../assets/fonts/Figtree_800ExtraBold.ttf";
import { AppTheme, BRAND_FONT } from "./AppTheme";
import { screenFor } from "./analytics";
import { MISSING_RELEASE_SETTINGS, PLATFORM } from "./config";

// A release build without its addresses would call localhost: say so loudly in the device log.
// The web build serves the API from its own address, so only the privacy notice address counts there.
const missing = MISSING_RELEASE_SETTINGS.filter((k) => PLATFORM !== "web" || k !== "EXPO_PUBLIC_API_URL");
if (typeof __DEV__ !== "undefined" && !__DEV__ && missing.length > 0) {
  console.error(`Release build is missing ${missing.join(", ")}. Without the API address it calls localhost; without the privacy address it shows no legal links.`);
}
import { AfterSaveHost } from "@/src/features/suggest/afterSave";
import { FeedbackButton } from "@/src/features/feedback/FeedbackButton";
import { hasRoute } from "./api";
import { useArrivals } from "./arrival";
import { playHaptic } from "./haptics";
import { holdSplash, splashCanHide, useHideSplash, type ColdOpen } from "./coldOpen";
import { ErrorBoundary } from "./ErrorBoundary";
import { useKeptAccountTerms, useNameGate, useTermsGate } from "./Gate";
import { setupNotificationChannels, useNotificationTaps } from "./notifications";
import { LinesAbove } from "./LinesAbove";
import { NotToldBanner, useNotTold } from "./NotToldBanner";
import { OfflineBanner, useOffline } from "./OfflineBanner";
import { OnePerson, onePersonPage } from "./onePerson";
import { ShellProvider, useSession, useShell } from "./Shell";
import { LiveBookingPort } from "@/src/features/plan/data/bookingPort";
import { loadAppearance, useReduceMotionSwitch, useThemeChoice } from "@/src/features/settings/appearance";

holdSplash();
// Read the saved theme choice while the splash is up, so a saved Dark never flashes light first.
void loadAppearance();

/** The app's root: touch handling, haptics, fonts, theme, services, error boundary, offline banner, notification taps. */
export function RootLayout() {
  // The words use the phone's own letters; only the brand's big moments have a letter of their own (brand v2, F21).
  const [loaded, error] = useFonts({ [BRAND_FONT]: Figtree800 });
  // The person's Appearance choice (System follows the phone) and the in-app Reduce motion switch (pb6).
  const themeChoice = useThemeChoice();
  const reduceMotion = useReduceMotionSwitch();
  const [shell, setShell] = useState<ColdOpen["shell"]>("booting");
  const fonts: ColdOpen["fonts"] = loaded ? "loaded" : error ? "failed" : "loading";
  // The splash goes once the first screen can draw: no timer, and a failed load still lets it go.
  useHideSplash(splashCanHide({ fonts, shell }));
  if (fonts === "loading") return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <HapticsProvider engine={playHaptic}>
          <AppTheme theme={themeChoice} reduceMotion={reduceMotion}>
            <ShellProvider onReady={() => setShell("ready")} onFailed={() => setShell("failed")}>
              <ErrorBoundary>
                <LiveBookingPort>
                  <AppStack />
                </LiveBookingPort>
              </ErrorBoundary>
            </ShellProvider>
          </AppTheme>
        </HapticsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Offline, with Retry asking the phone again: a "back online" answer hides the bar until the next change. */
function useOfflineWithRetry() {
  const live = useOffline();
  const [cleared, setCleared] = useState(false);
  // A change in the live state starts over: the Retry answer only covers the moment it was asked.
  const [seen, setSeen] = useState(live);
  if (seen !== live) {
    setSeen(live);
    setCleared(false);
  }
  const retry = useCallback(() => {
    void Network.getNetworkStateAsync?.()
      .then((s) => setCleared(s.isConnected !== false && s.isInternetReachable !== false))
      .catch(() => undefined);
  }, []);
  return { offline: live && !cleared, retry };
}

function AppStack() {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { offline, retry } = useOfflineWithRetry();
  // The strip stays drawn while it closes, and the page keeps its zero top inset until it has gone.
  const strip = useLeaving(offline || null);
  const notTold = useNotTold() !== null;
  const [linesHigh, setLinesHigh] = useState(0);
  const safe = useSafeAreaInsets();
  // Every page gives way to Android's keyboard here, once. The keyboard covers the bottom safe area, so none is left to keep.
  const keys = useKeyboardRoom();
  const insets = keys.room ? { ...safe, bottom: 0 } : safe;
  const router = useRouter();
  // The first-open and welcome pages are dark behind the clock in both themes. A banner above them covers that.
  const path = usePathname();
  const darkTop = (path === "/first-open" || path === "/welcome") && !strip.shown && !notTold;
  useScreenTracking();
  useNotificationRouting();
  useNameGate();
  const askingTerms = useTermsGate();
  useKeptAccountTerms();
  useEffect(() => {
    void setupNotificationChannels().catch(() => undefined);
  }, []);
  return (
    <PhoneBottomProvider value={safe.bottom}>
    <View onLayout={keys.onLayout} style={{ flex: 1, backgroundColor: theme.colors.bg, paddingBottom: keys.room }}>
      <StatusBar style={theme.name === "dark" || darkTop ? "light" : "dark"} />
      <View onLayout={(e) => setLinesHigh(Math.round(e.nativeEvent.layout.height))}>
        {/* Their buttons come where a page's own stood a moment ago, so they wait a second. The page knows of them too. */}
        <LinesTargets>
          <Settle ms={TELLS_MS} first={false} what={`${strip.shown}|${notTold}|${linesHigh}`}>
            <OfflineBanner offline={strip.shown === true} leaving={strip.leaving} onRetry={retry} />
            <NotToldBanner top={strip.shown ? 0 : insets.top} />
          </Settle>
        </LinesTargets>
      </View>
      <LinesAbove value={linesHigh + (strip.shown || notTold ? 0 : insets.top)}>
      {/* A banner covers the top safe area, so the screens below it start at zero. */}
      <SafeAreaInsetsContext.Provider value={strip.shown || notTold ? { ...insets, top: 0 } : insets}>
        <PagesTargets>
        <Stack screenLayout={onePersonPage} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.bg }, ...pageMove(reduced) }}>
          <Stack.Screen name="index" options={{ animation: "none" }} />
          <Stack.Screen name="(onboarding)" options={{ animation: "fade" }} />
          <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
          {/* A card's photo grows into these three (SharedPhoto in src/ui). */}
          {PHOTO_PAGES.map((name) => <Stack.Screen key={name} name={name} options={photoPageMove(reduced)} />)}
        </Stack>
        </PagesTargets>
        {/* pt5: testers only; draws nothing for anyone else. */}
        <OnePerson><FeedbackButton /></OnePerson>
        {/* The one after-save toast and tray, above every screen, pushed place and event pages too. */}
        <OnePerson>
          <AfterSaveHost
            bottomOffset={Math.max(insets.bottom, 25) + 64 + 12}
            onOpenItem={(i) => router.push((i.kind === "event" ? `/event/${i.id}` : `/place/${i.id}`) as never)}
          />
        </OnePerson>
        {/* Over the page, which stays as it is underneath: somebody with no note about the terms may be moved on in a moment. */}
        {askingTerms ? (
          <View testID="terms-asking" accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.bg, paddingTop: insets.top + 24 }]}>
            <ListRowSkeleton label="Loading" />
          </View>
        ) : null}
      </SafeAreaInsetsContext.Provider>
      </LinesAbove>
    </View>
    </PhoneBottomProvider>
  );
}

/** How a page arrives: the phone's own push, or a 150 ms fade under Reduce Motion (the phone's setting or the app's switch). */
export function pageMove(reduced: boolean) {
  return reduced ? ({ animation: "fade", animationDuration: MOTION.reduced } as const) : ({ animation: "default" } as const);
}

/** The pages a card's photo grows into, by route name. */
export const PHOTO_PAGES = ["place/[placeId]", "event/[eventId]", "thing/[activityId]"] as const;

/** On an Android where the photo move is switched off, these pages fade in; everywhere else they arrive like any page. */
export function photoPageMove(reduced: boolean) {
  return Platform.OS === "android" && !sharedPhotoOn() ? ({ animation: "fade", animationDuration: MOTION.reduced } as const) : pageMove(reduced);
}

/** Names the current screen for track() (a fixed list, never the path with its IDs). */
function useScreenTracking() {
  const pathname = usePathname();
  const { analytics } = useShell();
  useEffect(() => {
    analytics.setContext({ screen: screenFor(pathname) });
  }, [analytics, pathname]);
}

/** A tapped notification opens its screen and tells the API it was opened (B24). */
function useNotificationRouting() {
  const router = useRouter();
  const { api } = useShell();
  const session = useSession();
  const arrive = useArrivals();
  useNotificationTaps(({ path, notificationId }) => {
    if (path) void arrive(path).then((to) => to && router.push(to as never));
    // markNotificationOpened is in packages/contracts/src/notify.ts but not in the route table yet
    // (B24's request to B09). It starts working as soon as it is added.
    if (notificationId && session.status === "signedIn" && hasRoute("markNotificationOpened")) {
      void api.call("markNotificationOpened" as never, { params: { notificationId } } as never).catch(() => undefined);
    }
  });
}
