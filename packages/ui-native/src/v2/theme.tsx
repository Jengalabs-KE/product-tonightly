import { createContext, useContext, type ReactNode } from "react";
import { useColorScheme, type TextStyle } from "react-native";
import { kitV3 } from "./kitV3";
import { tokens } from "./tokens";

export type ThemeName = keyof typeof tokens.theme;
/** Brand v2's text styles plus the four kit v3 adds (footnote-em, caption-em, tab, num). */
export type TypeStyle = keyof typeof tokens.typography | keyof typeof kitV3.typography;

/** The kit v3 colour roles of a theme (prototype v3), without the shadow string `elev`. */
type KitColors = Record<Exclude<keyof (typeof kitV3.theme)["light"], "elev">, string>;

/** Hex colour plus an alpha byte (prototype v2 mixes colours with transparency the same way). */
const a = (hex: string, alpha: number) => `${hex.slice(0, 7)}${Math.round(alpha * 255).toString(16).padStart(2, "0").toUpperCase()}`;


/**
 * The theme roles from brand/v2/tokens.json, the kit v3 roles of prototype v3 (card, card-raised, sheet, fill, fill-2,
 * hair, glass, skel, map colours, soft status fills), and the few roles the kit still derives (glass edge, dim, on-photo).
 * Nothing here writes a brand colour of its own.
 */
function derive(name: ThemeName) {
  const t = tokens.theme[name];
  const n = tokens.color.neutral;
  const dark = name === "dark";
  const kit = Object.fromEntries(Object.entries(kitV3.theme[name]).filter(([key]) => key !== "elev")) as KitColors;
  return {
    ...t,
    ...kit,
    "glass-edge": a(n.white, dark ? 0.1 : 0.55),
    dim: dark ? a("#000000", 0.55) : a(n["grey-950"], 0.4),
    "on-photo": n.white,
    "on-photo-2": a(n.white, 0.82),
    "photo-glass": a(n["grey-950"], 0.45),
    /** Grouped rows inside a sheet: white in light, card-raised (grey 800) in dark. */
    "sheet-row": dark ? kit["card-raised"] : t.surface,
    "seg-track": a(t.text, dark ? 0.12 : 0.09),
    /** The bottom bar: the glass colour, nearly solid. The phone draws no blur, so what scrolls under must not read through. */
    "bar-glass": a(kit.glass, 0.97),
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

/** A token text style as a React Native style. No letter spacing and no all-capitals anywhere (F21). UI styles leave fontFamily unset (system font). */
export function typeStyle(theme: Theme, style: TypeStyle): TextStyle {
  if (style in kitV3.typography) {
    // Kit v3 styles use the phone's own font (no fontFamily), as the prototype's -apple-system stack does.
    const k = kitV3.typography[style as keyof typeof kitV3.typography];
    return { fontSize: k.fontSize, lineHeight: k.lineHeight, fontWeight: String(k.fontWeight) as TextStyle["fontWeight"], letterSpacing: 0 };
  }
  const t = tokens.typography[style as keyof typeof tokens.typography];
  return {
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    fontWeight: String(t.fontWeight) as TextStyle["fontWeight"],
    letterSpacing: 0,
    // A loaded file such as "Figtree_800ExtraBold" holds one weight: asked for a weight on top, Android falls back to
    // its own letter and the web draws it twice as thick.
    ...(t.fontFamily ? { fontFamily: theme.displayFont, ...(/_\d{3}/.test(theme.displayFont) ? { fontWeight: "normal" as const } : null) } : null),
  };
}

/** The kit v3 card shadow (prototype v3 `--elev`): a soft drop in light, a hairline in dark. */
export function kitElevation(theme: Theme) {
  return { boxShadow: kitV3.theme[theme.name].elev };
}

/** Token shadow as a boxShadow (RN 0.76+). Dark mode gets depth from lighter surfaces, so only a hairline. */
export function elevation(theme: Theme, name: "sm" | "md" | "lg") {
  if (theme.name === "dark") return { boxShadow: `0px 0px 0px 0.5px ${theme.colors.hair}` };
  const s = tokens.shadow[name];
  return { boxShadow: `${s.offsetX}px ${s.offsetY}px ${s.blur}px ${s.spread}px ${s.color}` };
}
