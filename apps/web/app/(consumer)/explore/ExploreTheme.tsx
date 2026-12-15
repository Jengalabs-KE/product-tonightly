"use client";

// The v2 root of the new Explore (and only the new Explore; the place search is drawn without it).
// The kit's ThemeProvider follows the device ("system"). The page's own choice, <html data-theme>, wins
// over it through explore-theme.css: this wrapper carries both themes' colours from the kit's tokens as
// --xpl-light-* and --xpl-dark-*, and that file maps them onto the kit's roles. Pure CSS, no script.
import type { CSSProperties, ReactNode } from "react";
import { ThemeProvider, kitV3, tokens } from "@tonightly/ui-web/v2";

type Role = keyof typeof tokens.theme.light;
const ROLES = Object.keys(tokens.theme.light) as Role[];
/** The kit v3 roles (prototype v3) the brand tokens do not already carry: card, sheet, fills, hairline, glass and the rest. */
type KitRole = keyof typeof kitV3.theme.light;
const KIT_ROLES = (Object.keys(kitV3.theme.light) as KitRole[]).filter((r) => !(r in tokens.theme.light));

export function exploreThemeVars(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of ROLES) {
    out[`--xpl-light-${r}`] = tokens.theme.light[r];
    out[`--xpl-dark-${r}`] = tokens.theme.dark[r];
  }
  for (const r of KIT_ROLES) {
    out[`--xpl-light-${r}`] = kitV3.theme.light[r];
    out[`--xpl-dark-${r}`] = kitV3.theme.dark[r];
  }
  return out;
}

export function ExploreTheme({ children }: { children: ReactNode }) {
  return (
    <div className="xpl-theme" style={exploreThemeVars() as CSSProperties}>
      <ThemeProvider theme="system" className="xpl-root">{children}</ThemeProvider>
    </div>
  );
}
