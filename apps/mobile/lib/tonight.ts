import { CATEGORIES, type Category, type CategoryCount } from "@tonightly/core";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Overline for the home screen, e.g. "FRIDAY NIGHT · NAIROBI". */
export function tonightLabel(now: Date, city = "Nairobi"): string {
  const day = DAYS[now.getDay()] ?? "";
  const hour = now.getHours();
  const part = hour < 5 ? "late night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : "night";
  return `${day} ${part} · ${city}`.toUpperCase();
}

/** Going-out categories, in the order the home screen shows them. */
export const BROWSE_CATEGORIES: Category[] = CATEGORIES.filter((c) => c !== "business");

export function countFor(counts: CategoryCount[] | null, category: Category): number | null {
  if (!counts) return null;
  return counts.find((c) => c.category === category)?.count ?? 0;
}

/** 57837 -> "57,837" without relying on Intl on every device. */
export function formatCount(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
