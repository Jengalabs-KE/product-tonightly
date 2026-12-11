import type { Analytics } from "@tonightly/analytics";
import type { useRouter } from "expo-router";
import type { HubItem } from "./cards";
import type { FeedName } from "./routes";

type Router = ReturnType<typeof useRouter>;

/** The tracking plan's feed names (packages/analytics) for B25's feeds. Feeds it has no name for are not sent. */
const TRACK_FEED: Partial<Record<FeedName | "search", "events_tonight" | "new_this_week" | "opening_soon" | "this_weekend" | "business_this_month" | "right_now" | "for_you" | "seen" | "collection" | "search">> = {
  events_tonight: "events_tonight",
  new_this_week: "new_this_week",
  opening_soon: "opening_soon",
  this_weekend: "this_weekend",
  business_this_month: "business_this_month",
  right_now: "right_now",
  for_you: "for_you",
  friends: "seen",
  collections: "collection",
  search: "search",
};

export function trackFeed(feed: FeedName | "search") {
  return TRACK_FEED[feed];
}

export type FeedLink = { feed: FeedName; occasion?: string; collectionId?: string; title?: string };

/**
 * Feed screens and Right Now open inside the Explore tab (`/explore?feed=...`): the router has no
 * feed route of its own yet (B12 request: `app/feed/[feed].tsx`).
 */
export function feedHref(l: FeedLink): string {
  const q = new URLSearchParams({ feed: l.feed });
  if (l.occasion) q.set("occasion", l.occasion);
  if (l.collectionId) q.set("collectionId", l.collectionId);
  if (l.title) q.set("title", l.title);
  return `/explore?${q.toString()}`;
}

/** Tomorrow's events. Not a ranked feed: the plain events list for one day. */
export const TOMORROW_HREF = "/explore?when=tomorrow";

/** Where a card goes. Returns null for a card with nowhere to go. */
export function hrefFor(item: HubItem): string | null {
  switch (item.kind) {
    case "place": return `/place/${item.id}`;
    case "event": return `/event/${item.id}`;
    case "deal": {
      if (!item.placeId) return null;
      // There is no deal route yet (B09 request): the place page shows the offer from these.
      const q = new URLSearchParams({ deal: item.title, dealEnds: item.until ?? "", dealTerms: item.terms ?? "", dealChecked: item.checked.text, dealStale: item.checked.stale ? "1" : "0", dealSource: item.source });
      return `/place/${item.placeId}?${q.toString()}`;
    }
    // Always by ID: an occasion alone would list every place with that tag, not this collection's places.
    case "list": return feedHref({ feed: "collections", collectionId: item.id, title: item.title });
    default: return item.placeId ? `/place/${item.placeId}` : item.eventId ? `/event/${item.eventId}` : null;
  }
}

const TARGET = { place: "place", event: "event", deal: "deal", list: "list", take: "take", visit: "take" } as const;

export function openItem(router: Router, analytics: Analytics, item: HubItem, feed: FeedName | "search" | null, position: number, from: ViewFrom = feed === "search" ? "search" : "feed") {
  const href = hrefFor(item);
  if (!href) return;
  const f = feed ? trackFeed(feed) : undefined;
  analytics.track("card_tapped", { ...(f ? { feed: f } : {}), position, target: TARGET[item.kind] });
  const extra = feed === "right_now" ? "&feed=right_now" : "";
  router.push((item.kind === "list" ? href : `${href}${href.includes("?") ? "&" : "?"}from=${from}${extra}`) as never);
}

/** "from" for place_viewed / event_viewed. */
export type ViewFrom = "feed" | "search" | "map" | "ask" | "plan" | "link" | "profile" | "list" | "notification" | "whatsapp";
