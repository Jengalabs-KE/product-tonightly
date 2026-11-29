// Tonightly's own icons, drawn to the Phosphor grid (brand/BRAND.md, Iconography):
// 24px grid, 2px round stroke, round caps and joins. Outline only for now; the
// "fill" weight draws the same outline (filled versions are a design task, see README).
// The same file is used by ui-web and ui-native; keep the copies identical.

export const CUSTOM_ICONS = {
  /** Huddle: three friends leaning in over a heart (the vote). */
  huddle:
    '<circle cx="12" cy="6" r="2.6"/><circle cx="5" cy="9" r="2.2"/><circle cx="19" cy="9" r="2.2"/>' +
    '<path d="M2.5 17.5c.4-2.6 2-4.2 4.4-4.4M21.5 17.5c-.4-2.6-2-4.2-4.4-4.4"/>' +
    '<path d="M12 21l-3-2.9a2 2 0 0 1 3-2.6 2 2 0 0 1 3 2.6z"/>',
  /** Pitch: a map pin with a plus (pitch a spot into a plan). */
  pitch: '<path d="M12 21.5s-7-6-7-11.6a7 7 0 0 1 14 0c0 5.6-7 11.6-7 11.6z"/><path d="M12 6.6v6.6M8.7 9.9h6.6"/>',
  /** Stamp: the moon badge with its inner ring and a tick. */
  stamp: '<circle cx="12" cy="12" r="9.2"/><circle cx="12" cy="12" r="5.8" stroke-dasharray="2 2.2"/><path d="M9.8 12.1l1.5 1.5 2.9-3.1"/>',
  /** Tilly: the moon bubble with two dot eyes. */
  tilly:
    '<path d="M20.2 11.2a8.2 8.2 0 1 0-4.1 7.1l4.2 1.9-1.1-4.3a8.2 8.2 0 0 0 1-4.7z"/>' +
    '<circle cx="9.4" cy="10.6" r="1.15" fill="currentColor" stroke="none"/><circle cx="14.6" cy="10.6" r="1.15" fill="currentColor" stroke="none"/>',
} as const;

export type CustomIconName = keyof typeof CUSTOM_ICONS;

export function customIconSvg(name: CustomIconName, color = "currentColor", strokeWidth = 2): string {
  const body = CUSTOM_ICONS[name].replace(/currentColor/g, color);
  return `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
