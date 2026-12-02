/**
 * The hub routes over fetch, for tests: places, events, saves, plans, feeds, search, ratings,
 * Takes, menu and reports, from B33's made-up Nairobi (packages/fixtures). Sign-in and consents
 * come from the shell's fakeApi. `mount` chooses which not-yet-contracted routes exist, so tests
 * cover both the ranked feeds and the fallbacks.
 */
import { buildWorld } from "@tonightly/fixtures";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";

export type Mount = { feeds?: boolean; takes?: boolean; menu?: boolean; reports?: boolean };
/** GET /trending: not mounted (default), down (503), or published items per kind (0 = a cold start). */
export type TrendingFake = "missing" | "down" | { events: number; places: number };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const missing = () => json(404, { error: { code: "not_found", message: "No such endpoint." } });

export function hubFake(o: { mount?: Mount; now?: Date; newAccount?: boolean; trending?: TrendingFake } = {}) {
  const now = o.now ?? new Date();
  const mount = { feeds: true, takes: true, menu: true, reports: false, ...o.mount };
  const base = fakeApi({ newAccount: o.newAccount });
  const world = buildWorld({ anchor: now });
  const t = world.tables;
  const places = t.places.filter((p) => p.listing_status === "live").slice(0, 40);
  const events = t.events.filter((e) => places.some((p) => p.id === e.place_id)).slice(0, 30);
  const saves = new Map<string, { id: string; placeId: string | null; eventId: string | null }>();
  const hits: string[] = [];
  let n = 0;

  const card = (p: (typeof places)[number]) => ({
    id: p.id, name: p.name, category: p.category, subcategory: p.subcategory, location: p.location, areaId: null,
    priceBand: p.price_band, pricePerHeadMinor: p.price_per_head_minor, currency: p.currency, status: p.status, isClaimed: !!p.claimed_by, distanceM: 800,
  });
  const ev = (e: (typeof events)[number]) => ({
    id: e.id, title: e.title, category: e.category, startsAt: e.starts_at, endsAt: e.ends_at, placeId: e.place_id, venueText: e.venue_text,
    priceFromMinor: e.price_from_minor, currency: e.currency, status: "scheduled", label: "verified", lastChecked: now.toISOString(),
  });
  const placeRow = (p: (typeof places)[number], flags: string[] = []) => ({
    kind: "place", id: p.id, score: 1, parts: {}, flags, reason: {}, mix: {},
    display: { name: p.name, category: p.category, subcategory: p.subcategory, area: p.area, lat: p.location.lat, lng: p.location.lng, from: "device", travel_min: 6, distance_km: 0.8, price_per_head_minor: p.price_per_head_minor, currency: p.currency, status: p.status, take_count: 0, open_now: true, checked_at: new Date(now.getTime() - 2 * 86_400_000).toISOString(), source: "Tonightly checks" },
  });
  const eventRow = (e: (typeof events)[number]) => ({
    kind: "event", id: e.id, score: 1, parts: {}, flags: [], reason: {}, mix: {},
    display: { title: e.title, category: e.category, starts_at: e.starts_at, ends_at: e.ends_at, venue: places.find((p) => p.id === e.place_id)?.name, place_id: e.place_id, area: "Westlands", price_from_minor: e.price_from_minor, currency: "KES", status: "scheduled", label: "verified", checked_at: now.toISOString(), organiser: "Made-up Events (fixture)", ticket_url: "https://tickets.example.test/e/1", time_zone: "Africa/Nairobi" },
  });

  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    const path = u.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    hits.push(`${method} ${path}${u.search}`);
    let m: RegExpMatchArray | null;
    if (path === "/places" && method === "GET") {
      const q = u.searchParams.get("q")?.toLowerCase();
      return json(200, { places: places.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, Number(u.searchParams.get("limit") ?? 20)).map(card) });
    }
    if ((m = path.match(/^\/places\/([^/]+)$/))) {
      const p = places.find((x) => x.id === m![1]);
      if (!p) return json(404, { error: { code: "not_found", message: "That place isn't listed." } });
      return json(200, { place: { ...card(p), distanceM: null, address: p.address, cityId: null, phone: p.phone, whatsapp: p.whatsapp_number, website: p.website, instagram: p.instagram_handle, hours: p.hours as unknown as Record<string, unknown>, bookingMethod: p.booking_method, groupCapacity: p.group_capacity, ageLimit: p.age_limit, description: p.description, opensOn: p.opens_on, lastVerified: new Date(now.getTime() - 3 * 86_400_000).toISOString(), lastSeen: null, credits: [{ source: "fixture", licence: "made-up", attribution: "Made-up data (fixture)" }] } });
    }
    if (path === "/events" && method === "GET") {
      const placeId = u.searchParams.get("placeId");
      return json(200, { events: events.filter((e) => !placeId || e.place_id === placeId).map(ev) });
    }
    if ((m = path.match(/^\/events\/([^/]+)$/))) {
      const e = events.find((x) => x.id === m![1]);
      if (!e) return json(404, { error: { code: "not_found", message: "That event isn't listed." } });
      return json(200, { event: { ...ev(e), description: e.description ?? null, ticketUrl: "https://tickets.example.test/e/1", organiserName: "Made-up Events (fixture)", performers: [], ageLimit: null, dressCode: null, cityId: null, timeZone: "Africa/Nairobi" } });
    }
    if (path === "/me/saves" && method === "GET") return json(200, { saves: [...saves.values()].map((s) => ({ ...s, collectionId: null, folder: null, createdAt: now.toISOString() })) });
    if (path === "/me/saves" && method === "PUT") {
      const b = JSON.parse(String(init?.body));
      const s = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, placeId: b.placeId ?? null, eventId: b.eventId ?? null };
      saves.set(s.id, s);
      return json(200, { save: { ...s, collectionId: null, folder: null, createdAt: now.toISOString() } });
    }
    if ((m = path.match(/^\/me\/saves\/([^/]+)$/)) && method === "DELETE") {
      saves.delete(m[1]!);
      return json(200, { ok: true });
    }
    if (path === "/plans" && method === "GET") {
      return json(200, { plans: [{ id: "6f0e2c1a-0000-4000-8000-000000000001", title: "Friday dinner", occasion: "dinner", status: "voting", planDate: null, deadline: new Date(now.getTime() + 3 * 3600_000).toISOString(), myRole: "member", myState: "in", memberCount: 5 }] });
    }
    if ((m = path.match(/^\/plans\/([^/]+)\/pitches$/)) && method === "POST") {
      const b = JSON.parse(String(init?.body));
      return json(201, { pitch: { id: "6f0e2c1a-0000-4000-8000-0000000000aa", placeId: b.placeId ?? null, eventId: b.eventId ?? null, byTilly: false, note: null, source: b.source, reason: null, flags: [], status: "active", target: null, pitchedBy: null, mine: true, createdAt: now.toISOString() }, warning: "This place may not work for someone in the group: price.", replacedPitchId: null, allowance: { limit: 2, used: 1, left: 1 } });
    }
    if ((m = path.match(/^\/feeds\/([a-z_]+)$/))) {
      if (!mount.feeds) return missing();
      const feed = m[1]!;
      const items = feed === "events_tonight" || feed === "this_weekend" ? events.slice(0, 6).map(eventRow)
        : feed === "friends" ? []
          : places.slice(0, 8).map((p, i) => placeRow(p, i === 0 ? ["unconfirmed:allergy:peanut"] : i === 1 ? ["adults_only", "hours_unknown"] : []));
      return json(200, { feed, items, page: 0, hasMore: false, tookMs: 3, ...(feed === "friends" ? { coldStart: "no_follows", prompt: "start_plan" } : {}) });
    }
    if (path === "/search") {
      if (!mount.feeds) return missing();
      const q = (u.searchParams.get("q") ?? "").toLowerCase();
      const results = places.filter((p) => p.name.toLowerCase().includes(q.split(" ")[0] ?? "")).slice(0, 10).map((p) => ({ ...placeRow(p), relevance: 1 }));
      return json(200, { results, understood: { text: q, areaIds: [], areas: q.includes("westlands") ? ["Westlands"] : [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] }, hasMore: false, tookMs: 2 });
    }
    if ((m = path.match(/^\/places\/([^/]+)\/ratings$/))) {
      if (!mount.takes) return missing();
      return json(200, { placeId: m[1], tonightly: { state: "rated", label: "Rated on Tonightly", rating: 4.4, count: 12, verifiedShare: 0.5, byLevel: { v0: 6, v1: 4, v2: 2, v3: 0 }, spread: { "1": 0, "2": 1, "3": 2, "4": 4, "5": 5 }, criteria: [] }, friends: { rating: 4.6, count: 2 }, removedForRules: null, howRatingsWork: "How ratings work on Tonightly." });
    }
    if ((m = path.match(/^\/(places|events)\/([^/]+)\/takes$/))) {
      if (!mount.takes) return missing();
      return json(200, { takes: [], nextBefore: null });
    }
    if ((m = path.match(/^\/places\/([^/]+)\/menu$/))) {
      if (!mount.menu) return missing();
      return json(200, { menu: { source: "venue_upload", fetchedAt: now.toISOString(), confirmedByVenueAt: now.toISOString(), items: [
        { id: "d1", name: "Groundnut stew", section: "Mains", priceMinor: 120000, currency: "KES", dietLabels: [], allergens: ["peanut"], mayContain: [], allergensConfirmed: true },
        { id: "d2", name: "Pilau", section: "Mains", priceMinor: 90000, currency: "KES", dietLabels: ["halal"], allergens: [], mayContain: [], allergensConfirmed: true },
      ] } });
    }
    if (path === "/trending" && method === "GET") {
      const tr = o.trending ?? "missing";
      if (tr === "missing") return missing();
      if (tr === "down") return json(503, { error: { code: "unavailable", message: "Down for a moment." } });
      const kind = u.searchParams.get("kind") === "place" ? "place" : "event";
      const reasons = [{ signal: "rsvp", count: 12 }, { signal: "save", count: 5 }];
      const items = kind === "place"
        ? places.slice(0, tr.places).map((p, i) => ({ kind, rank: i + 1, reasons, isNew: false, place: card(p), event: null }))
        : events.slice(0, tr.events).map((e, i) => ({ kind, rank: i + 1, reasons, isNew: i === 0, place: null, event: ev(e) }));
      return json(200, { kind, cityId: "00000000-0000-4000-8000-000000000001", items });
    }
    if (path === "/reports" && method === "POST") {
      if (!mount.reports) return json(400, { error: { code: "bad_request", message: "Check the target type." } });
      return json(201, { report: { id: "r1", status: "open", createdAt: now.toISOString() } });
    }
    return base.fetch(url, init);
  }) as typeof fetch;

  return { ...base, fetch: fetchImpl, hits, world, places, events, saves };
}
