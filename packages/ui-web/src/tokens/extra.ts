/**
 * Kit colours that the prototype (design/prototype/styles.css) uses but brand/tokens.json does not name yet:
 * soft tints behind status badges and notices, and text colours for Glow. They are proposed for tokens.json
 * (owned by brand) and live here until then.
 * Two values differ from the prototype because they failed AA: WhatsApp green #1F8A4C -> #1D8248 (white text 4.38 -> 4.84),
 * and error badge text on its tint uses #BE2836 (4.90) instead of #D12F3E (4.15). Every pair is checked in test/contrast.test.ts.
 */
import { tokens } from "./generated";

const c = tokens.color;

export const extra = {
  light: {
    "primary-text": c.brand.dusk,
    "success-soft": c.status["success-100"],
    "warning-soft": c.status["warning-100"],
    "error-soft": c.status["error-100"],
    "error-strong": "#BE2836",
    "glow-text": c.brand["glow-700"],
    "glow-soft": "#FFEBDD",
    "flare-soft": "#FFE3EE",
    "badge-glow": c.brand["glow-300"],
    "on-badge-glow": c.neutral.ink,
    "on-success": "#FFFFFF",
    "glass": "#1C1A21B3",
    "on-glass": "#FFFFFF",
    "scrim": "#1C1A2180",
    "whatsapp": "#1D8248",
    "on-whatsapp": "#FFFFFF",
  },
  dark: {
    "primary-text": c.brand["dusk-300"],
    "success-soft": "#173A2C",
    "warning-soft": "#3D2E14",
    "error-soft": "#45222A",
    "error-strong": c.status["error-300"],
    "glow-text": c.brand["glow-300"],
    "glow-soft": "#3E2C22",
    "flare-soft": "#432435",
    "badge-glow": c.brand["glow-300"],
    "on-badge-glow": c.neutral.ink,
    "on-success": c.neutral["grey-950"],
    "glass": "#1C1A21B3",
    "on-glass": "#FFFFFF",
    "scrim": "#000000A3",
    "whatsapp": "#1D8248",
    "on-whatsapp": "#FFFFFF",
  },
} as const;

export type ThemeName = "light" | "dark";
export type ThemeColors = { [K in keyof (typeof tokens.theme)["light"]]: string } & {
  [K in keyof (typeof extra)["light"]]: string;
};

export const themeColors: Record<ThemeName, ThemeColors> = {
  light: { ...tokens.theme.light, ...extra.light },
  dark: { ...tokens.theme.dark, ...extra.dark },
};
