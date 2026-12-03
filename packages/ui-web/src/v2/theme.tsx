import { createContext, useContext, type ReactNode } from "react";
import { tokens } from "./tokens";

export type ThemeName = keyof typeof tokens.theme;
const Ctx = createContext<ThemeName | "system">("light");

export type ThemeProviderProps = {
  /** "system" follows the device (prefers-color-scheme). */
  theme?: ThemeName | "system";
  className?: string;
  children: ReactNode;
};

/**
 * Root of the v2 kit. It scopes the brand v2 tokens and the kit styles to its subtree (class .p2),
 * so v1 screens on the same page are not touched. Load "@tonightly/ui-web/v2.css" once.
 */
export function ThemeProvider({ theme = "system", className, children }: ThemeProviderProps) {
  return (
    <Ctx.Provider value={theme}>
      <div className={["p2", `p2-${theme}`, className].filter(Boolean).join(" ")}>{children}</div>
    </Ctx.Provider>
  );
}

export function useThemeName(): ThemeName | "system" {
  return useContext(Ctx);
}
