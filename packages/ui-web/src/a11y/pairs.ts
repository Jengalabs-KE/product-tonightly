/**
 * Every foreground/background pair the kit's components draw, by theme key.
 * test/contrast.test.ts checks each one against WCAG AA in light and dark.
 * When you add a colour pairing to a component, add it here.
 */
import type { Level } from "./contrast";
import type { ThemeColors } from "../tokens/extra";
import { tokens } from "../tokens/generated";
import { AVATAR_COLORS } from "../lib/format";

type Key = keyof ThemeColors;
export type Pair = { use: string; fg: Key | `#${string}`; bg: Key | `#${string}`; level: Level; base?: Key | `#${string}` };

const ink = tokens.color.neutral.ink as `#${string}`;
const white = "#FFFFFF" as const;
const night = tokens.color.brand.night as `#${string}`;
const glow300 = tokens.color.brand["glow-300"] as `#${string}`;
const glow200 = tokens.color.gradient.moon[0]!.color as `#${string}`;
const glowEnd = tokens.color.gradient.moon[1]!.color as `#${string}`;
const flare = tokens.color.brand.flare as `#${string}`;
const dusk = tokens.color.brand.dusk as `#${string}`;
const success = tokens.color.status.success as `#${string}`;
const grey50 = tokens.color.neutral["grey-50"] as `#${string}`;

export const pairs: Pair[] = [
  // Text
  { use: "Body text on page", fg: "text", bg: "bg", level: "text" },
  { use: "Body text on card", fg: "text", bg: "surface", level: "text" },
  { use: "Body text on input / soft surface", fg: "text", bg: "surface-2", level: "text" },
  { use: "Secondary text on page", fg: "text-2", bg: "bg", level: "text" },
  { use: "Secondary text on card", fg: "text-2", bg: "surface", level: "text" },
  { use: "Muted text on page", fg: "text-muted", bg: "bg", level: "text" },
  { use: "Muted text on card", fg: "text-muted", bg: "surface", level: "text" },
  { use: "Muted text on soft surface (placeholder, locked stamp)", fg: "text-muted", bg: "surface-2", level: "text" },
  { use: "Link / primary text on page", fg: "primary-text", bg: "bg", level: "text" },
  { use: "Link / primary text on card", fg: "primary-text", bg: "surface", level: "text" },
  { use: "Accent text (event time overline) on card", fg: "accent-text", bg: "surface", level: "text" },
  { use: "Glow text on card", fg: "glow-text", bg: "surface", level: "text" },
  { use: "Success text on card", fg: "success", bg: "surface", level: "text" },
  { use: "Warning text on card", fg: "warning", bg: "surface", level: "text" },
  { use: "Error text on card", fg: "error", bg: "surface", level: "text" },
  { use: "Error text on page", fg: "error", bg: "bg", level: "text" },
  // Buttons
  { use: "Primary button", fg: "on-primary", bg: "primary", level: "text" },
  { use: "Secondary button / soft chip", fg: "primary-text", bg: "primary-soft", level: "text" },
  { use: "Ghost / danger button on page", fg: "text", bg: "bg", level: "text" },
  { use: "Glow button (moon gradient, top)", fg: ink, bg: glow200, level: "text" },
  { use: "Glow button (moon gradient, bottom)", fg: ink, bg: glowEnd, level: "text" },
  { use: "Dark button", fg: "on-button-dark", bg: "button-dark", level: "text" },
  { use: "Dark button fill on page", fg: "button-dark", bg: "bg", level: "ui" },
  { use: "White button", fg: ink, bg: white, level: "text" },
  { use: "WhatsApp / M-Pesa button", fg: "on-whatsapp", bg: "whatsapp", level: "text" },
  { use: "Selected chip", fg: "on-primary", bg: "primary", level: "text" },
  // Badges
  { use: "New / Live badge", fg: "on-accent", bg: "accent", level: "text" },
  { use: "Glow badge (Deal, Tilly's pick)", fg: "on-badge-glow", bg: "badge-glow", level: "text" },
  { use: "Dusk badge (Found)", fg: "primary-text", bg: "primary-soft", level: "text" },
  { use: "Success badge (Verified)", fg: "success", bg: "success-soft", level: "text" },
  { use: "Warning badge (Unconfirmed)", fg: "warning", bg: "warning-soft", level: "text" },
  { use: "Error badge", fg: "error-strong", bg: "error-soft", level: "text" },
  { use: "Promo badge (Not claimed)", fg: "text-muted", bg: "surface-2", level: "text" },
  { use: "Glass badge over the darkest art", fg: "on-glass", bg: "glass", level: "text", base: night },
  { use: "Glass badge over the lightest art", fg: "on-glass", bg: "glass", level: "text", base: glow200 },
  { use: "White badge over art", fg: ink, bg: white, level: "text" },
  { use: "Freshness pill", fg: "success", bg: "success-soft", level: "text" },
  { use: "Stale freshness", fg: "warning", bg: "bg", level: "text" },
  { use: "Credential pill (Claimed)", fg: "primary-text", bg: "primary-soft", level: "text" },
  // Notices
  { use: "Warning notice text", fg: "text", bg: "warning-soft", level: "text" },
  { use: "Success notice text", fg: "text", bg: "success-soft", level: "text" },
  { use: "Dusk notice text", fg: "text", bg: "primary-soft", level: "text" },
  { use: "Plain notice text", fg: "text-2", bg: "surface-2", level: "text" },
  { use: "Error notice text", fg: "text", bg: "error-soft", level: "text" },
  { use: "Warning notice icon", fg: "warning", bg: "warning-soft", level: "ui" },
  { use: "Error notice icon", fg: "error-strong", bg: "error-soft", level: "ui" },
  // Huddle and swipe
  { use: "Huddle idle button", fg: "text", bg: "surface-2", level: "text" },
  { use: "Huddle In selected", fg: "on-accent", bg: "accent", level: "text" },
  { use: "Huddle Maybe selected", fg: ink, bg: glow300, level: "text" },
  { use: "Huddle Pass selected", fg: "bg", bg: "text", level: "text" },
  { use: "Round In button icon", fg: "on-accent", bg: "accent", level: "ui" },
  { use: "Round Maybe icon", fg: "glow-text", bg: "surface", level: "ui" },
  // Plan card and It's on (night gradient)
  { use: "Text on night plum", fg: white, bg: night, level: "text" },
  { use: "Text on night gradient end", fg: white, bg: "#4A2A90", level: "text" },
  { use: "Deadline badge on plan card", fg: ink, bg: glow300, level: "text" },
  // Stamps
  { use: "Stamp: Glow", fg: ink, bg: glow300, level: "text" },
  { use: "Stamp: Flare", fg: ink, bg: flare, level: "text" },
  { use: "Stamp: Dusk", fg: white, bg: dusk, level: "text" },
  { use: "Stamp: Verified", fg: white, bg: success, level: "text" },
  // Avatars use 42% of their size in a black-weight face, so 3:1 large text applies at 32px and up; the palette passes 4.5 anyway.
  ...AVATAR_COLORS.map((c): Pair => ({ use: `Avatar initial on ${c}`, fg: white, bg: c, level: "text" })),
  // Tracker
  { use: "Tracker done dot", fg: "on-success", bg: "success", level: "ui" },
  { use: "Tracker now dot", fg: "on-primary", bg: "primary", level: "ui" },
  // Tilly
  { use: "Tilly bubble", fg: "text", bg: "surface", level: "text" },
  { use: "Tilly bubble, tinted (Before I book)", fg: "text", bg: "primary-soft", level: "text" },
  { use: "Tilly name label", fg: "primary-text", bg: "surface", level: "text" },
  { use: "My message bubble", fg: "on-primary", bg: "primary", level: "text" },
  // Tab bar and controls
  { use: "Inactive tab label", fg: "text-muted", bg: "surface", level: "text" },
  { use: "Active tab label", fg: "primary-text", bg: "surface", level: "text" },
  { use: "Segmented control, selected", fg: "text", bg: "surface", level: "text" },
  { use: "Segmented control, idle", fg: "text-muted", bg: "surface-2", level: "text" },
  { use: "Toggle on (track vs page)", fg: "primary", bg: "surface", level: "ui" },
  { use: "Toggle off (track vs page)", fg: "text-muted", bg: "bg", level: "ui" },
  { use: "Toggle off (track vs card)", fg: "text-muted", bg: "surface", level: "ui" },
  { use: "Star rating on card", fg: "glow-text", bg: "surface", level: "ui" },
  { use: "Error icon in error state", fg: "error-strong", bg: "error-soft", level: "ui" },
  { use: "Focus ring on page", fg: "primary", bg: "bg", level: "ui" },
  { use: "Focus ring on card", fg: "primary", bg: "surface", level: "ui" },
  { use: "Slider handle ring", fg: "primary", bg: "surface", level: "ui" },
  { use: "Dark-theme text on night plum hero", fg: grey50, bg: night, level: "text" },
];
