import { useTheme } from "@tonightly/ui-native";
import { Stack } from "expo-router";
import { OnboardingProvider } from "./Onboarding";

export function OnboardingLayout() {
  const c = useTheme().colors;
  return (
    <OnboardingProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "slide_from_right" }} />
    </OnboardingProvider>
  );
}
