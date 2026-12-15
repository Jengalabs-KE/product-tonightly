import { ThemeProvider as ThemeV1 } from "@tonightly/ui-native";
import { ReduceMotionProvider, ThemeProvider as ThemeV2 } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";

/**
 * Both themes, side by side, until every screen is on kit v2. The shell and screens on kit v2 read the v2 theme
 * (Cobalt, decision 34); screens another group has not moved yet still read the v1 theme. Both follow the phone's light
 * or dark setting the same way, so a screen never changes theme halfway.
 *
 * This is the one shell file that imports the old kit (a named exception in the kit-only scan): it is the bridge.
 * `theme` is the person's Appearance choice (System follows the phone); `reduceMotion` is the in-app switch.
 * The v2 theme gets no display font here: Figtree is not loaded yet, and no shell part uses a display style.
 */
export function AppTheme({ theme = "system", fonts, reduceMotion = false, children }: { theme?: "light" | "dark" | "system"; fonts?: "system"; reduceMotion?: boolean; children: ReactNode }) {
  return (
    <ThemeV1 theme={theme} fonts={fonts} reduceMotion={reduceMotion}>
      <ThemeV2 theme={theme}>
        <ReduceMotionProvider on={reduceMotion}>{children}</ReduceMotionProvider>
      </ThemeV2>
    </ThemeV1>
  );
}
