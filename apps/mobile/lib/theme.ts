import { themes, type Theme } from "@tonightly/tokens";
import { useColorScheme } from "react-native";

/** Font family names as loaded in app/_layout.tsx (one name per weight on native). */
export const fonts = {
  display: "BricolageGrotesque_800ExtraBold",
  displaySemi: "BricolageGrotesque_600SemiBold",
  body: "PlusJakartaSans_400Regular",
  bodyMedium: "PlusJakartaSans_500Medium",
  bodySemi: "PlusJakartaSans_600SemiBold",
  bodyBold: "PlusJakartaSans_700Bold",
} as const;

export function useTheme(): Theme & { scheme: "light" | "dark" } {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  return { ...themes[scheme], scheme };
}
