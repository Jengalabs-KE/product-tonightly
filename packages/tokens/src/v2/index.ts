import { tokens } from "./generated";

/** Brand v2 (Cobalt, decision 34): the tokens of prototype v2 (decision 41). */
export { tokens };
export type Tokens = typeof tokens;
export type ThemeName = keyof typeof tokens.theme;
export type Theme = (typeof tokens.theme)[ThemeName];

export const themes = tokens.theme;
export const colors = tokens.color;
export const space = tokens.space;
export const radius = tokens.radius;
export const typography = tokens.typography;
export const motion = tokens.motion;

/**
 * Fonts. v2 uses the phone's own font for all UI text (San Francisco on iOS, Roboto on Android,
 * the system stack on the web). Figtree (Google Fonts, OFL) is only for the display styles:
 * "Everyone's in.", "It's on.", "You're booked." and big money numbers.
 */
export const fontFamilies = {
  display: "Figtree",
  body: null,
  mono: null,
} as const;
