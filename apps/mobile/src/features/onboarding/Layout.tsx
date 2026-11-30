import { useTheme } from "@tonightly/ui-native";
import { Stack } from "expo-router";
import { OnboardingProvider } from "./Onboarding";

export function OnboardingLayout() {
  const c = useTheme().colors;
  return (
    <OnboardingProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "slide_from_right" }}>
        {/* Step 1 follows sign-in: no swipe back to the code screen. */}
        <Stack.Screen name="persona" options={{ gestureEnabled: false }} />
        <Stack.Screen name="first-open" options={{ animation: "fade" }} />
      </Stack>
    </OnboardingProvider>
  );
}
