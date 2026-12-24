import { useTheme } from "../me/kit";
import { MOTION, useReducedMotion } from "@tonightly/ui-native/v2";
import { Stack } from "expo-router";
import { onePersonPage } from "@/src/shell/onePerson";
import { OnboardingProvider } from "./Onboarding";

export function OnboardingLayout() {
  const c = useTheme().colors;
  // Reduce Motion (the phone's setting or the app's own switch): no step slides, each one is a 150 ms fade.
  const move = useReducedMotion()
    ? ({ animation: "fade", animationDuration: MOTION.reduced } as const)
    : ({ animation: "slide_from_right" } as const);
  return (
    <OnboardingProvider>
      <Stack screenLayout={onePersonPage} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, ...move }}>
        {/* The first sign-up step and the end follow sign-in: no swipe back to the code screen. */}
        <Stack.Screen name="name" options={{ gestureEnabled: false }} />
        <Stack.Screen name="agree" options={{ gestureEnabled: false }} />
        <Stack.Screen name="moved" options={{ gestureEnabled: false }} />
        <Stack.Screen name="food-consent" options={{ presentation: "modal" }} />
        <Stack.Screen name="first-open" options={{ animation: "fade" }} />
        {/* Welcome takes over from the first-open moment with one fade. */}
        <Stack.Screen name="welcome" options={{ animation: "fade" }} />
      </Stack>
    </OnboardingProvider>
  );
}
