import { CATEGORIES, type Category } from "@tonightly/core";
import { colors } from "@tonightly/tokens";

/** Pin colour per category. Brand colours first; business is quiet because it is the catch-all. */
export const CATEGORY_COLORS: Record<Category, string> = {
  food: colors.brand.glow,
  drinks: colors.brand.dusk,
  nightlife: colors.brand.flare,
  events: colors.status["warning-300"],
  hospitality: colors.brand["dusk-700"],
  business: colors.neutral.muted,
  family: colors.status.success,
  culture: colors.brand["flare-600"],
  wellness: colors.status["success-300"],
  getaways: "#1A8FA6",
};

/** Going-out categories are on by default; the everyday "business" catch-all starts off. */
export const DEFAULT_CATEGORIES: Category[] = CATEGORIES.filter((c) => c !== "business");
