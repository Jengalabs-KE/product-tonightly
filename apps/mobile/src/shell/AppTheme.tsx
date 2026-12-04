import { ThemeProvider as ThemeV1 } from "@tonightly/ui-native";
import { ThemeProvider as ThemeV2 } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";

/**
<<<<<<< HEAD
 * Both themes, side by side, until every screen is on kit v2. Screens drawn with kit v2 read the v2 theme (Cobalt,
 * decision 34); screens another workstream has not moved yet still read the v1 theme. Both follow the phone's light or
 * dark setting the same way, so a screen never changes theme halfway. No haptics engine is passed (expo-haptics is not
 * an app dependency yet), so the kit's haptics stay off.
=======
 * Both themes, side by side, until every screen is on kit v2. The shell and screens on kit v2 read the v2 theme
 * (Cobalt, decision 34); screens another group has not moved yet still read the v1 theme. Both follow the phone's light
 * or dark setting the same way, so a screen never changes theme halfway.
 *
 * This is the one shell file that imports the old kit (a named exception in the kit-only scan): it is the bridge.
 * The v2 theme gets no display font here: Figtree is not loaded yet, and no shell part uses a display style.
>>>>>>> origin/main
 */
export function AppTheme({ theme = "system", fonts, children }: { theme?: "light" | "dark" | "system"; fonts?: "system"; children: ReactNode }) {
  return (
    <ThemeV1 theme={theme} fonts={fonts}>
<<<<<<< HEAD
      {/* The display font (big moments and money only) is a weight the app already loads. */}
      <ThemeV2 theme={theme} displayFont={fonts === "system" ? undefined : "PlusJakartaSans_800ExtraBold"}>{children}</ThemeV2>
=======
      <ThemeV2 theme={theme}>{children}</ThemeV2>
>>>>>>> origin/main
    </ThemeV1>
  );
}
