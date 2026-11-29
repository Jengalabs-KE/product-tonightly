/**
 * Theme colours for the kit: brand/tokens.json themes plus the kit extras in extra.json
 * (soft tints and text colours the prototype uses that tokens.json does not name yet).
 */
import { tokens, extra } from "./generated";

export { extra };
export type ThemeName = "light" | "dark";
export type ThemeColors = { [K in keyof (typeof tokens.theme)["light"]]: string } & {
  [K in keyof (typeof extra)["light"]]: string;
};

export const themeColors: Record<ThemeName, ThemeColors> = {
  light: { ...tokens.theme.light, ...extra.light },
  dark: { ...tokens.theme.dark, ...extra.dark },
};
