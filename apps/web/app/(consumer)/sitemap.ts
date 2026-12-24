// Every live place and upcoming event, so search engines can reach pages Explore's lists don't show.
// Built from the API on each ask (its addresses hold the listing's name, so a hidden one must leave at once; asks
// within half a minute share the answers): one search per kind of place and launch area (the API returns at
// most 50 per search), de-duplicated.
import type { MetadataRoute } from "next";
import { launchAreas } from "@/src/consumer/lib/areas";
import { collectionHref, publishedCollections } from "@/src/consumer/lib/collections";
import { SITE_URL } from "@/src/consumer/lib/config";
import { eventHref, placeHref } from "@/src/consumer/lib/format";
import { sharedServerApi } from "@/src/consumer/lib/server-api";
import { weekRange } from "@/src/consumer/lib/time";

export const dynamic = "force-dynamic";

const KINDS = ["food", "drinks", "nightlife", "culture", "family", "hospitality", "wellness", "business", "events"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const api = sharedServerApi({ forViewer: false });
  const out: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${SITE_URL}/explore`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/events`, changeFrequency: "hourly", priority: 0.8 },
    ...["/privacy", "/terms", "/community-rules", "/takedown-policy", "/child-safety", "/delete-account"].map(
      (path) => ({ url: `${SITE_URL}${path}`, changeFrequency: "monthly" as const, priority: 0.2 }),
    ),
  ];
  const seen = new Set<string>();
  for (const area of launchAreas()) {
    const lists = await Promise.all(
      KINDS.map((category) =>
        api.call("searchPlaces", { query: { category, near: `${area.centre.lat},${area.centre.lng}`, radiusM: 3000, limit: 50 } }).then((r) => r.places, () => []),
      ),
    );
    for (const p of lists.flat()) {
      if (seen.has(p.id) || p.status === "closed_permanently") continue;
      seen.add(p.id);
      out.push({ url: SITE_URL + placeHref(p), changeFrequency: "weekly", priority: 0.6 });
    }
  }
  for (const c of (await publishedCollections(api)).list) out.push({ url: SITE_URL + collectionHref(c.id), changeFrequency: "weekly", priority: 0.6 });
  const events = await api.call("listEvents", { query: { ...weekRange(new Date()), limit: 100 } }).then((r) => r.events, () => []);
  for (const e of events) if (e.status !== "cancelled") out.push({ url: SITE_URL + eventHref(e), changeFrequency: "daily", priority: 0.5 });
  return out;
}
