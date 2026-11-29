import { PLACE_CATEGORIES, type PlaceCategory } from "@tonightly/core";
import { colors } from "@tonightly/tokens";

/** Pin colour per category. Brand colours first; "other" is quiet because it is the catch-all. */
export const CATEGORY_COLORS: Record<PlaceCategory, string> = {
  food: colors.brand.glow,
  drinks: colors.brand.dusk,
  nightlife: colors.brand.flare,
  events: colors.status["warning-300"],
  hospitality: colors.brand["dusk-700"],
  business: "#2F6FDB",
  family: colors.status.success,
  culture: colors.brand["flare-600"],
  wellness: colors.status["success-300"],
  getaways: "#1A8FA6",
  other: colors.neutral.muted,
};

/** The 10 categories are on by default; the everyday "other" catch-all starts off. */
export const DEFAULT_CATEGORIES: PlaceCategory[] = PLACE_CATEGORIES.filter((c) => c !== "other");
