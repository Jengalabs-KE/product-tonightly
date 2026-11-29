import { tokens } from "./generated";

export { tokens };
export type Tokens = typeof tokens;
export type ThemeName = keyof typeof tokens.theme;
export type Theme = (typeof tokens.theme)[ThemeName];

export const themes = tokens.theme;
export const colors = tokens.color;
export const space = tokens.space;
export const radius = tokens.radius;
export const typography = tokens.typography;

/** Font names as loaded in the apps (Google Fonts, OFL). */
export const fontFamilies = {
  display: "Bricolage Grotesque",
  body: "Plus Jakarta Sans",
  mono: "JetBrains Mono",
} as const;
