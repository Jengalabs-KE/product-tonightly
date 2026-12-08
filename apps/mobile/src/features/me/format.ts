import type { ArtKind } from "@tonightly/ui-native";

/** "2h ago", "Yesterday", "3 Dec" (Nairobi wording, no seconds). */
export function ago(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "Just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(t).toLocaleDateString("en-KE", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
}

/** A person's name for screens: first name, else @handle, else "Someone". */
export function nameOf(p: { firstName: string | null; handle: string | null } | null | undefined): string {
  if (!p) return "Former user";
  return p.firstName ?? (p.handle ? `@${p.handle}` : "Someone");
}

const ART_BY_CATEGORY: Record<string, ArtKind> = {
  food: "dinner", drinks: "rooftop", nightlife: "music", events: "music", hospitality: "pool", business: "expo",
  family: "brunch", culture: "comedy", wellness: "cafe", getaways: "pool",
};
const ART_BY_SUB: Array<[RegExp, ArtKind]> = [[/cafe|coffee|bakery/, "cafe"], [/grill|nyama|barbecue|bbq|street/, "grill"], [/brunch|breakfast/, "brunch"], [/comedy|theatre/, "comedy"], [/rooftop|cocktail/, "rooftop"]];

/** The brand illustration for a place or event (photos come later; DESIGN-NOTES "What is left"). */
export function artFor(category: string | null | undefined, subcategory?: string | null): ArtKind {
  const sub = (subcategory ?? "").toLowerCase();
  for (const [re, k] of ART_BY_SUB) if (re.test(sub)) return k;
  return ART_BY_CATEGORY[category ?? ""] ?? "dinner";
}

/** A stable small number from an ID, to vary the illustration. */
export function variantFor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 3;
}
