import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, useColorScheme, type TextStyle } from "react-native";
import { tokens } from "./tokens/generated";
import { themeColors, type ThemeColors, type ThemeName } from "./tokens/extra";

export type TypeVariant = keyof typeof tokens.typography;
type Weight = 400 | 500 | 600 | 700 | 800;

/**
 * Font family names per weight. React Native (Android in particular) needs one family name per weight.
 * The default matches @expo-google-fonts/bricolage-grotesque and @expo-google-fonts/plus-jakarta-sans,
 * which the mobile app loads. Pass fonts="system" to use the platform font with fontWeight instead.
 */
export type FontMap = {
  display: Partial<Record<Weight, string>>;
  body: Partial<Record<Weight, string>>;
  mono?: string;
  /** Also set fontWeight. Leave off on Android with per-weight families (it can fall back to the system font). */
  withWeight?: boolean;
};

export const EXPO_GOOGLE_FONTS: FontMap = {
  display: { 600: "BricolageGrotesque_600SemiBold", 700: "BricolageGrotesque_700Bold", 800: "BricolageGrotesque_800ExtraBold" },
  body: {
    400: "PlusJakartaSans_400Regular", 500: "PlusJakartaSans_500Medium", 600: "PlusJakartaSans_600SemiBold",
    700: "PlusJakartaSans_700Bold", 800: "PlusJakartaSans_800ExtraBold",
  },
};

/** Browser preview: the Google Fonts family names with a weight (the gallery's web build uses this). */
export const WEB_FONTS: FontMap = {
  display: { 600: "Bricolage Grotesque", 700: "Bricolage Grotesque", 800: "Bricolage Grotesque" },
  body: { 400: "Plus Jakarta Sans", 500: "Plus Jakarta Sans", 600: "Plus Jakarta Sans", 700: "Plus Jakarta Sans", 800: "Plus Jakarta Sans" },
  mono: "JetBrains Mono",
  withWeight: true,
};

export type Theme = {
  name: ThemeName;
  colors: ThemeColors;
  space: typeof tokens.space;
  radius: typeof tokens.radius;
  fonts: FontMap | "system";
  /** Largest text-size multiplier honoured per text role (display text grows less so headlines still fit). */
  maxScale: { display: number; body: number };
  reduceMotion: boolean;
};

const Ctx = createContext<Theme | null>(null);

export type ThemeProviderProps = {
  /** "system" follows the device setting. */
  theme?: ThemeName | "system";
  fonts?: FontMap | "system";
  /** The app's Reduce motion switch: true stops motion even when the phone allows it. */
  reduceMotion?: boolean;
  children: ReactNode;
};

export function useReduceMotion(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => live && setOn(!!v)).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v: boolean) => setOn(!!v));
    return () => {
      live = false;
      sub?.remove?.();
    };
  }, []);
  return on;
}

export function makeTheme(name: ThemeName, fonts: FontMap | "system" = EXPO_GOOGLE_FONTS, reduceMotion = false): Theme {
  return { name, colors: themeColors[name], space: tokens.space, radius: tokens.radius, fonts, maxScale: { display: 1.3, body: 2 }, reduceMotion };
}

export function ThemeProvider({ theme = "system", fonts = EXPO_GOOGLE_FONTS, reduceMotion: forced, children }: ThemeProviderProps) {
  const scheme = useColorScheme();
  // The app's own Reduce motion switch turns motion off whatever the phone says; off, the phone decides.
  const reduceMotion = useReduceMotion() || !!forced;
  const name: ThemeName = theme === "system" ? (scheme === "dark" ? "dark" : "light") : theme;
  return <Ctx.Provider value={makeTheme(name, fonts, reduceMotion)}>{children}</Ctx.Provider>;
}

const fallback = makeTheme("light");
/** The current theme. Works outside a provider (light) so single components can be previewed. */
export const useTheme = (): Theme => useContext(Ctx) ?? fallback;

/** Text style for a type token, with the right per-weight font family. */
export function typeStyle(theme: Theme, variant: TypeVariant, weightOverride?: Weight): TextStyle {
  const t = tokens.typography[variant] as { fontFamily: readonly string[]; fontWeight: number; fontSize: number; lineHeight: number; letterSpacing: number; textTransform?: string };
  const weight = (weightOverride ?? t.fontWeight) as Weight;
  const isDisplay = t.fontFamily[0] === tokens.font.family.display[0];
  return {
    ...fontFor(theme, isDisplay ? "display" : "body", weight),
    fontSize: t.fontSize,
    lineHeight: t.lineHeight,
    letterSpacing: t.letterSpacing,
    ...(t.textTransform ? { textTransform: t.textTransform as TextStyle["textTransform"] } : null),
  };
}

export function fontFor(theme: Theme, family: "display" | "body" | "mono", weight: Weight = 400): TextStyle {
  if (theme.fonts === "system") return { fontWeight: String(weight) as TextStyle["fontWeight"], ...(family === "mono" ? { fontFamily: "monospace" } : null) };
  if (family === "mono") return { fontFamily: theme.fonts.mono ?? "monospace" };
  const map = theme.fonts[family];
  const w = theme.fonts.withWeight ? { fontWeight: String(weight) as TextStyle["fontWeight"] } : null;
  const exact = map[weight];
  if (exact) return { fontFamily: exact, ...w };
  const nearest = (Object.keys(map).map(Number) as Weight[]).sort((a, b) => Math.abs(a - weight) - Math.abs(b - weight))[0];
  return nearest ? { fontFamily: map[nearest], ...w } : { fontWeight: String(weight) as TextStyle["fontWeight"] };
}
