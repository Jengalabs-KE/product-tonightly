import { ThemeProvider as ThemeV1 } from "@tonightly/ui-native";
import { ThemeProvider as ThemeV2 } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";

/**
 * Both themes, side by side, until every screen is on kit v2. Screens drawn with kit v2 read the v2 theme (Cobalt,
 * decision 34); screens another workstream has not moved yet still read the v1 theme. Both follow the phone's light or
 * dark setting the same way, so a screen never changes theme halfway. No haptics engine is passed (expo-haptics is not
 * an app dependency yet), so the kit's haptics stay off.
 */
export function AppTheme({ theme = "system", fonts, children }: { theme?: "light" | "dark" | "system"; fonts?: "system"; children: ReactNode }) {
  return (
    <ThemeV1 theme={theme} fonts={fonts}>
      {/* The display font (big moments and money only) is a weight the app already loads. */}
      <ThemeV2 theme={theme} displayFont={fonts === "system" ? undefined : "PlusJakartaSans_800ExtraBold"}>{children}</ThemeV2>
    </ThemeV1>
  );
}
