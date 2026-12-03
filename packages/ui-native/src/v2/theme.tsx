import { createContext, useContext, type ReactNode } from "react";
import { useColorScheme, type TextStyle } from "react-native";
import { tokens } from "./tokens";

export type ThemeName = keyof typeof tokens.theme;
export type TypeStyle = keyof typeof tokens.typography;

/** Hex colour plus an alpha byte (prototype v2 mixes colours with transparency the same way). */
const a = (hex: string, alpha: number) => `${hex.slice(0, 7)}${Math.round(alpha * 255).toString(16).padStart(2, "0").toUpperCase()}`;

/** `color-mix(in srgb, fg t, bg)` as a solid hex: the prototype's soft status fills. */
const mix = (fg: string, bg: string, t: number) => {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(fg, i) * t + ch(bg, i) * (1 - t)).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
};

/**
 * The theme roles from brand/v2/tokens.json, plus the roles prototype v2 derives from them in styles.css
 * (fill, hair, glass, on-photo, dim). Nothing here writes a brand colour of its own.
 */
function derive(name: ThemeName) {
  const t = tokens.theme[name];
  const n = tokens.color.neutral;
  const dark = name === "dark";
  return {
    ...t,
    fill: a(t.text, 0.06),
    "fill-2": a(t.text, 0.1),
    hair: a(t.text, dark ? 0.14 : 0.12),
    glass: a(t.surface, dark ? 0.7 : 0.72),
    "glass-edge": a(n.white, dark ? 0.1 : 0.55),
    dim: dark ? a("#000000", 0.55) : a(n["grey-950"], 0.4),
    "on-photo": n.white,
    "on-photo-2": a(n.white, 0.82),
    "photo-glass": a(n["grey-950"], 0.45),
    /** Sheets in dark mode sit on grey 900, grouped rows on grey 800. */
    sheet: dark ? n["grey-900"] : t.surface,
    "sheet-row": dark ? n["grey-800"] : t.surface,
    /** Feed cards (Takes) lift onto surface-2 in dark mode. */
    card: dark ? t["surface-2"] : t.surface,
    /* kit v3 controls (pui29): the fixed roles come with `t` (brand/v2/tokens.json); these mix from them as the prototype does */
    "success-soft": mix(t.success, t.surface, 0.14),
    "warning-soft": mix(t.warning, t.surface, 0.14),
    "error-soft": mix(t.error, t.surface, 0.12),
    "seg-track": a(t.text, dark ? 0.12 : 0.09),
    /** The knob and segment-thumb shadow colour (`shadow.knob`). */
    "knob-shadow": tokens.shadow.knob.color,
  };
}

export type Colors = ReturnType<typeof derive>;
export const themeColors: Record<ThemeName, Colors> = { light: derive("light"), dark: derive("dark") };

export type Theme = {
  name: ThemeName;
  colors: Colors;
  space: typeof tokens.space;
  radius: typeof tokens.radius;
  /** Font for the display styles only (big moments and money). Everything else uses the phone's font. */
  displayFont: string;
};

export function makeTheme(name: ThemeName, displayFont = "Figtree"): Theme {
  return { name, colors: themeColors[name], space: tokens.space, radius: tokens.radius, displayFont };
}

const Ctx = createContext<Theme | null>(null);

export type ThemeProviderProps = {
  /** "system" follows the device. */
  theme?: ThemeName | "system";
  /**
   * The family name the app loaded for Figtree 800, e.g. "Figtree_800ExtraBold" from @expo-google-fonts/figtree.
   * Only the display styles use it.
   */
  displayFont?: string;
  children: ReactNode;
};

export function ThemeProvider({ theme = "system", displayFont, children }: ThemeProviderProps) {
  const scheme = useColorScheme();
  const name: ThemeName = theme === "system" ? (scheme === "dark" ? "dark" : "light") : theme;
  return <Ctx.Provider value={makeTheme(name, displayFont)}>{children}</Ctx.Provider>;
}

/** The v2 theme; light when no provider is mounted. */
export function useTheme(): Theme {
  return useContext(Ctx) ?? makeTheme("light");
}

/** A token text style as a React Native style. UI styles leave fontFamily unset (system font). */
export function typeStyle(theme: Theme, style: TypeStyle): TextStyle {
  const t = tokens.typography[style];
  return {
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    fontWeight: String(t.fontWeight) as TextStyle["fontWeight"],
    letterSpacing: t.letterSpacing,
    ...(t.fontFamily ? { fontFamily: theme.displayFont } : null),
  };
}

/** Token shadow as a boxShadow (RN 0.76+). Dark mode gets depth from lighter surfaces, so only a hairline. */
export function elevation(theme: Theme, name: "sm" | "md" | "lg") {
  if (theme.name === "dark") return { boxShadow: `0px 0px 0px 0.5px ${theme.colors.hair}` };
  const s = tokens.shadow[name];
  return { boxShadow: `${s.offsetX}px ${s.offsetY}px ${s.blur}px ${s.spread}px ${s.color}` };
}
