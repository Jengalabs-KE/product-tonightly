// The collections the web can open: the ones the team published (from the collections feed) and,
// until there are any, six occasions answered by fixed searches. A tile is only ever shown for a
// collection that has something in it, so nothing on the home page is a dead end.
// Types only from the contracts package: the API's tests run these same searches.
import type { Client } from "@tonightly/contracts";

export type Row = { kind: "place" | "event"; id: string; display: Record<string, unknown> };
export type Art = "dinner" | "grill" | "brunch" | "music" | "rooftop" | "expo" | "cafe" | "pool";

export type Occasion = {
  key: string;
  title: string;
  /** One line under the title, saying what is on the page. */
  blurb: string;
  art: Art;
  variant: number;
  /** Each is one search; the page shows what any of them finds. Filters only, never free words. */
  searches: Array<{ kinds: "place" | "event"; tags?: string; subcategories?: string }>;
  /** Or a feed that already means exactly this. */
  feed?: "business_this_month";
};

const MUSIC = "live-music,nightlife-live-music";

export const OCCASIONS: Occasion[] = [
  { key: "date-nights", title: "Date nights", blurb: "Places marked as good for a date.", art: "dinner", variant: 0,
    searches: [{ kinds: "place", tags: "good-for-dates" }] },
  { key: "big-groups", title: "Big groups", blurb: "Places marked as good for a big group. Call ahead for large tables.", art: "grill", variant: 0,
    searches: [{ kinds: "place", tags: "big-groups" }] },
  { key: "sunday-brunch", title: "Sunday brunch", blurb: "Places that do brunch. Check their Sunday hours before you go.", art: "brunch", variant: 0,
    searches: [
      { kinds: "place", tags: "brunch" },
      { kinds: "place", subcategories: "brunch,hospitality-brunch,breakfast_and_brunch_restaurant" },
    ] },
  { key: "live-music", title: "Live music", blurb: "Gigs coming up and places known for live music.", art: "music", variant: 1,
    searches: [
      { kinds: "event", subcategories: MUSIC },
      { kinds: "place", tags: "live-music" },
      { kinds: "place", subcategories: `${MUSIC},music_venue,jazz_and_blues_venue` },
    ] },
  { key: "rooftops", title: "Rooftops", blurb: "Places with a rooftop.", art: "rooftop", variant: 0,
    searches: [{ kinds: "place", tags: "rooftop" }] },
  { key: "business-this-month", title: "Business this month", blurb: "Conferences, expos and meetups in the next 30 days.", art: "expo", variant: 0,
    searches: [], feed: "business_this_month" },
];

const LIMIT = 24;

function rowsOf(items: Array<{ kind: string; id: string; display: unknown }>): Row[] {
  return items.flatMap((i) =>
    (i.kind === "place" || i.kind === "event") && i.display && typeof i.display === "object"
      ? [{ kind: i.kind, id: i.id, display: i.display as Record<string, unknown> }]
      : [],
  );
}

/** What an occasion holds right now. `failed` means we could not ask, which is not the same as empty. */
export async function occasionRows(api: Client, o: Occasion): Promise<{ rows: Row[]; failed: boolean }> {
  let failed = false;
  const none = (): Row[] => {
    failed = true;
    return [];
  };
  const found = o.feed
    ? [await api.call("getFeed", { params: { feed: o.feed }, query: { pageSize: LIMIT } }).then((r) => rowsOf(r.items), none)]
    : await Promise.all(o.searches.map((s) => api.call("search", { query: { ...s, limit: LIMIT } }).then((r) => rowsOf(r.results), none)));
  const seen = new Map<string, Row>();
  for (const row of found.flat()) seen.set(`${row.kind}:${row.id}`, row);
  return { rows: [...seen.values()], failed };
}

export type Published = { id: string; title: string; places: number; events: number };

/** The team's published collections that have something to open, in the feed's order. */
export async function publishedCollections(api: Client): Promise<{ list: Published[]; failed: boolean }> {
  try {
    const r = await api.call("getFeed", { params: { feed: "collections" }, query: { pageSize: 50 } });
    const list = r.items.flatMap((i) => {
      const d = (i.display ?? {}) as Record<string, unknown>;
      const places = typeof d.places === "number" ? d.places : 0;
      const events = typeof d.events === "number" ? d.events : 0;
      return i.kind === "list" && typeof d.title === "string" && places + events > 0 ? [{ id: i.id, title: d.title, places, events }] : [];
    });
    return { list, failed: false };
  } catch {
    return { list: [], failed: true };
  }
}

export type Tile = { key: string; title: string; href: string; art: Art; variant: number };

export const collectionHref = (key: string) => `/collections/${key}`;

/** A picture that suits a published collection's title. */
function artForTitle(title: string): Art {
  const t = title.toLowerCase();
  if (/music|birthday/.test(t)) return "music";
  if (/brunch|family/.test(t)) return "brunch";
  if (/rooftop|drinks|after.work/.test(t)) return "rooftop";
  if (/pool|day pass/.test(t)) return "pool";
  if (/table|group/.test(t)) return "grill";
  if (/event|2027|conference/.test(t)) return "expo";
  if (/under|new/.test(t)) return "cafe";
  return "dinner";
}

/** The home page's tiles: published collections, or else the occasions that have something in them. */
export async function homeTiles(api: Client): Promise<Tile[]> {
  const { list } = await publishedCollections(api);
  if (list.length) {
    return list.map((c, i) => ({ key: c.id, title: c.title, href: collectionHref(c.id), art: artForTitle(c.title), variant: i % 3 }));
  }
  const filled = await Promise.all(OCCASIONS.map(async (o) => ((await occasionRows(api, o)).rows.length ? o : null)));
  return filled.flatMap((o) => (o ? [{ key: o.key, title: o.title, href: collectionHref(o.key), art: o.art, variant: o.variant }] : []));
}

export type CollectionView =
  | { state: "ok"; title: string; blurb: string | null; rows: Row[] }
  /** Unknown, taken down, or nothing in it can be opened any more. */
  | { state: "unavailable" }
  /** We could not reach the listings. */
  | { state: "down" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadCollection(api: Client, key: string): Promise<CollectionView> {
  const occasion = OCCASIONS.find((o) => o.key === key);
  if (occasion) {
    const { rows, failed } = await occasionRows(api, occasion);
    if (rows.length) return { state: "ok", title: occasion.title, blurb: occasion.blurb, rows };
    return { state: failed ? "down" : "unavailable" };
  }
  if (!UUID.test(key)) return { state: "unavailable" };
  const id = key.toLowerCase();
  const [published, items] = await Promise.all([
    publishedCollections(api),
    api.call("getFeed", { params: { feed: "collections" }, query: { collectionId: id, pageSize: 50 } }).then((r) => rowsOf(r.items), () => null),
  ]);
  if (published.failed || items === null) return { state: "down" };
  const entry = published.list.find((c) => c.id === id);
  if (!entry || !items.length) return { state: "unavailable" };
  return { state: "ok", title: entry.title, blurb: null, rows: items };
}
