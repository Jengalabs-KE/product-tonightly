import { createContext, useContext, type ReactNode } from "react";
import { cx } from "./lib/util";
import { themeColors, type ThemeName } from "./tokens/extra";

const ThemeCtx = createContext<ThemeName | "system">("system");

export type ThemeProviderProps = {
  /** "system" follows prefers-color-scheme. */
  theme?: ThemeName | "system";
  className?: string;
  children: ReactNode;
};

/**
 * Wraps a part of the page in a theme. Import "@tonightly/ui-web/styles.css" once.
 * For a whole page you can instead set data-theme="dark" on <html>.
 */
export function ThemeProvider({ theme = "system", className, children }: ThemeProviderProps) {
  return (
    <ThemeCtx.Provider value={theme}>
      <div className={cx("tn-root", theme !== "system" && `tn-${theme}`, className)} data-theme={theme === "system" ? undefined : theme}>
        {children}
      </div>
    </ThemeCtx.Provider>
  );
}

export const useThemeName = () => useContext(ThemeCtx);
/** Resolved colours, for drawing (canvas, charts). Falls back to light when following the system. */
export const useThemeColors = () => themeColors[useThemeName() === "dark" ? "dark" : "light"];
