import { ThemeProvider as ThemeV1 } from "@tonightly/ui-native";
import { ReduceMotionProvider, ThemeProvider as ThemeV2 } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";

/** The name the brand letter is loaded under (shell/RootLayout). */
export const BRAND_FONT = "Figtree_800ExtraBold";

/**
 * Both themes, side by side, until every screen is on kit v2. The shell and screens on kit v2 read the v2 theme
 * (Cobalt, decision 34); screens another group has not moved yet still read the v1 theme. Both follow the phone's light
 * or dark setting the same way, so a screen never changes theme halfway.
 *
 * This is the one shell file that imports the old kit (a named exception in the kit-only scan): it is the bridge.
 * `theme` is the person's Appearance choice (System follows the phone); `reduceMotion` is the in-app switch.
 * Letters (brand v2): both kits write in the phone's own face. Figtree 800 is the one loaded letter, for the display styles
 * alone ("It's on.", the welcome line, stamps).
 */
export function AppTheme({ theme = "system", fonts = "system", reduceMotion = false, children }: { theme?: "light" | "dark" | "system"; fonts?: "system"; reduceMotion?: boolean; children: ReactNode }) {
  return (
    <ThemeV1 theme={theme} fonts={fonts} reduceMotion={reduceMotion}>
      <ThemeV2 theme={theme} displayFont={BRAND_FONT}>
        <ReduceMotionProvider on={reduceMotion}>{children}</ReduceMotionProvider>
      </ThemeV2>
    </ThemeV1>
  );
}
