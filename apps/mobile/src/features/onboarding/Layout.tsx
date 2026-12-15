import { useTheme } from "../me/kit";
import { Stack } from "expo-router";
import { OnboardingProvider } from "./Onboarding";

export function OnboardingLayout() {
  const c = useTheme().colors;
  return (
    <OnboardingProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "slide_from_right" }}>
        {/* The first sign-up step and the end follow sign-in: no swipe back to the code screen. */}
        <Stack.Screen name="name" options={{ gestureEnabled: false }} />
        <Stack.Screen name="moved" options={{ gestureEnabled: false }} />
        <Stack.Screen name="food-consent" options={{ presentation: "modal" }} />
        <Stack.Screen name="first-open" options={{ animation: "fade" }} />
      </Stack>
    </OnboardingProvider>
  );
}
