// The Today feed of decision 42: its sections, in order, and the data each one takes.
// Platform-neutral: packages/ui-web/src/v2/feed.ts is a byte-for-byte copy (a test checks it).

export type Person = { name: string; photo?: string | null; out?: boolean };

/** The live plan on Today (the hero over the feed). */
export type PlanSummary = {
  /** "Amani's crew · Friday 8:00pm". */
  context: string;
  title: string;
  /** "Saffron Yard is leading". */
  status?: string;
  people: Person[];
  /** "4 in · picks close 6pm". */
  count: string;
  photo?: string | null;
};

export type PlaceItem = { id: string; title: string; meta: string; photo?: string | null; tag?: string; tagKind?: "neutral" | "live" | "new" | "glass" };
export type EventItem = { id: string; title: string; meta: string; photo?: string | null; date?: string };
export type TrendingItem = {
  id: string;
  title: string;
  meta: string;
  photo?: string | null;
  /** The buzz label's text, for the buzz slot ("150+ mentions"). The label itself is drawn by the buzz component. */
  buzz?: string;
  /** Where the talk comes from, one line. */
  why?: string;
};
export type TakeItem = {
  id: string;
  author: Person;
  place: string;
  when: string;
  kind?: string;
  photo?: string | null;
  rating?: number;
  criteria?: string;
  text?: string;
  reactions?: { yummy?: number; helpful?: number };
};
export type FriendRowItem = { id: string; person: Person; action: string; sub?: string; thumb?: string | null };
export type CollectionItem = { id: string; title: string; count: number; photo?: string | null };

export type Loadable<T> = { items: T[]; loading?: boolean };

export type TodayFeedData = {
  tonight: Loadable<PlaceItem>;
  trending: Loadable<TrendingItem>;
  weekend: Loadable<EventItem>;
  /** Takes come first as full cards, then visits, saves and "is going" as rows. */
  friends: { takes: TakeItem[]; rows: FriendRowItem[]; loading?: boolean };
  fresh: Loadable<PlaceItem>;
  collections: Loadable<CollectionItem>;
};

export type TodaySectionId = keyof TodayFeedData;

/** Decision 42, in this order, under the live plan. The trending title names the city (Nairobi at launch). */
export const TODAY_SECTIONS: ReadonlyArray<{ id: TodaySectionId; title: (city: string) => string }> = [
  { id: "tonight", title: () => "Tonight near you" },
  { id: "trending", title: (city) => `Trending in ${city}` },
  { id: "weekend", title: () => "This weekend" },
  { id: "friends", title: () => "From your friends" },
  { id: "fresh", title: () => "New this week" },
  { id: "collections", title: () => "Collections" },
];

export const TRENDING_NOTE = "Talked about this week on Instagram, ticket sites, the press and Plansy.";
export const BUZZ_FOOTNOTE = "Buzz shows only when enough people are talking. Tap a label to see where it comes from.";
/** Brand copy (brand/BRAND.md, empty states). */
export const FRIENDS_EMPTY = "Your feed is quiet. Add friends to see where they've been.";

export function sectionCount(data: TodayFeedData, id: TodaySectionId): number {
  if (id === "friends") return data.friends.takes.length + data.friends.rows.length;
  return data[id].items.length;
}

export function sectionLoading(data: TodayFeedData, id: TodaySectionId): boolean {
  return !!data[id].loading;
}

/** Every section loading: what Today shows before the first response. */
export function loadingFeed(): TodayFeedData {
  const l = { items: [], loading: true };
  return { tonight: l, trending: l, weekend: l, friends: { takes: [], rows: [], loading: true }, fresh: l, collections: l };
}

/** Nothing yet (a new account in a quiet area). */
export function emptyFeed(): TodayFeedData {
  return { tonight: { items: [] }, trending: { items: [] }, weekend: { items: [] }, friends: { takes: [], rows: [] }, fresh: { items: [] }, collections: { items: [] } };
}
