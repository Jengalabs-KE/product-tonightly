import { ART_SVG, type ArtName } from "./art";
import { kitV3 } from "./generated";

/**
 * Kit v3 (prototype v3, approved 13 Dec 2026): the kit roles prototype v3 adds on top of brand v2
 * (card, sheet, fills, hairline, glass, skeleton, map colours, elevation, the art palette), and the
 * Nairobi art set. Brand colours, type and spacing stay in "@tonightly/tokens/v2".
 */
export { kitV3, ART_SVG, type ArtName };
export type KitV3 = typeof kitV3;
export type KitV3ThemeName = keyof typeof kitV3.theme;
export const ART_NAMES = Object.keys(ART_SVG) as ArtName[];
