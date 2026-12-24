import { QUIET_AREA_CARDS, type TodayCard, type TodayRow, type TodayResponse } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { flaggedAdult, leaveOut18 } from "../../lib/age";
import { notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { gateWhere, readConsent, viewerSwitches } from "../consents/switch";
import { feedFor } from "./discovery";
import { trendingFeed, trendState } from "./trending";
import { TODAY_ROW_TITLES, isReliable, todayPlan, type TodayChip, type TodayRowKey } from "../../../../../packages/ranking/src/index";

/**
 * Today (plan/17 F7, T22, T23, T24; plan/19 step 3). One call gives the rows, in the order the city
 * clock and the chip say. Every ranked card comes from the one suggestion engine through `feedFor`
 * (the same code as `GET /feeds/:feed`); this module only picks which feed fills which row, keeps
 * rows with no data honest (an empty line, never made-up cards or numbers), and never reads a
 * personal signal for a signed-out person or one who has said no to personalisation (the SQL's
 * rule, kept by `feedFor`).
 */

type FeedItem = {
  kind: string;
  id: string;
  flags?: string[];
  display: Record<string, unknown>;
  match?: TodayCard["match"] | undefined;
  mix?: Record<string, unknown>;
};

const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const isoOf = (v: unknown): string | null => {
  const t = typeof v === "string" || v instanceof Date ? new Date(v) : null;
  return t && Number.isFinite(t.getTime()) ? t.toISOString() : null;
};
/** The warnings a card needs when the engine did not rank it (U3), in the engine's own flag words. */
const EVENT_FLAGS = new Set(["sold_out", "cancelled", "postponed", "moved", "expected"]);
/** The age limit in the ranking's own flag word: information the card shows, whoever looks. */
const ageFlag = (limit: number | null | undefined): string | null => (!limit || limit < 18 ? null : limit === 18 ? "adults_only" : `age_limit:${limit}`);
export const eventFlags = (e: { status?: string | null; label?: string | null; ageLimit?: number | null }): string[] =>
  [e.status && EVENT_FLAGS.has(e.status) ? e.status : null, e.label === "unconfirmed" ? "unconfirmed" : null, ageFlag(e.ageLimit)].filter((x): x is string => !!x);
export const placeFlags = (p: { status?: string | null; hoursKnown?: boolean; ageLimit?: number | null }): string[] =>
  [p.status && p.status !== "open" ? p.status : null, p.hoursKnown === false ? "hours_unknown" : null, ageFlag(p.ageLimit)].filter((x): x is string => !!x);

/** A feed item as a Today card. Only what the row holds; a missing fact stays null. */
export function cardFromFeed(it: FeedItem, facts: string[] = []): TodayCard | null {
  if (it.kind !== "place" && it.kind !== "event") return null;
  const d = it.display ?? {};
  const name = str(d.name) ?? str(d.title);
  if (!name) return null;
  const minor = it.kind === "place" ? num(d.price_per_head_minor) : num(d.price_from_minor);
  return {
    kind: it.kind,
    id: it.id,
    name,
    area: str(d.area),
    category: str(d.category) ?? "other",
    startsAt: str(d.starts_at),
    priceFromKes: minor === null ? null : Math.round(minor / 100),
    flags: [...(it.flags ?? [])],
    match: it.match ?? null,
    facts,
    checkedAt: isoOf(it.kind === "place" ? d.verified_at : d.checked_at),
  };
}

const SIGNAL_LINE: Record<string, (n: number) => string> = {
  save: (n) => `${n} saved on Plansy`,
  take: (n) => `${n} new Takes`,
  rsvp: (n) => `${n} going`,
  link_out: (n) => `${n} opened the booking link`,
  buzz_mention: (n) => `${n} public mentions`,
  new_source: () => "New on our listings",
  pitch: (n) => `${n} pitched in plans`,
  pick: (n) => `${n} picked in plans`,
};
const factLines = (reasons: { signal: string; count: number }[]): string[] =>
  reasons.filter((r) => r.count > 0).slice(0, 3).map((r) => (SIGNAL_LINE[r.signal] ?? (() => ""))(r.count)).filter(Boolean);

const EMPTY: Record<TodayRowKey, string> = {
  right_now: "Nothing to show here right now. Check back soon, or look in Explore.",
  trending_near: "Nothing is trending yet. When people here start saving and planning somewhere, it shows up here.",
  social: "We have no social media numbers for this city yet, so there is nothing to show.",
  whats_on: "No events listed for this time yet.",
  picks: "We have no picks for this time yet.",
  new_rising: "Nothing new is rising yet.",
  reliable: "No place has enough Takes yet to call it reliable.",
  visited: "Places you have been will show here.",
  want_to_go: "Places you save will show here.",
};

/** What the trend rows say while the hourly run is switched off. */
export const TRENDS_PAUSED_EMPTY = "Trend counts are switched off for now.";

/** A small cache of the viewer's own saved and visited places, as cards. */
async function mine(deps: Deps, viewer: string, kind: "visited" | "want_to_go"): Promise<TodayCard[]> {
  const rows = await deps.db.asUser(viewer, (tx) =>
    kind === "want_to_go"
      ? tx<{ id: string; name: string; category: string; area: string | null; price: number | null; status: string; lastVerified: Date | null; hoursKnown: boolean; ageLimit: number | null }[]>`
          select p.id, p.name, p.category, a.name as area, p.price_per_head_minor as price,
                 p.status, p.last_verified, coalesce(p.hours, '{}'::jsonb) <> '{}'::jsonb as hours_known, p.age_limit
            from public.saves s join public.places p on p.id = s.place_id
            left join public.areas a on a.id = p.area_id
           where s.user_id = ${viewer} and private.place_is_live(p.id) and private.is_going_out(p.category, p.subcategory)
             and not exists (select 1 from public.visits v where v.user_id = ${viewer} and v.place_id = p.id)
           order by s.created_at desc limit 12`
      : tx<{ id: string; name: string; category: string; area: string | null; price: number | null; status: string; lastVerified: Date | null; hoursKnown: boolean; ageLimit: number | null }[]>`
          select p.id, p.name, p.category, a.name as area, p.price_per_head_minor as price,
                 p.status, p.last_verified, coalesce(p.hours, '{}'::jsonb) <> '{}'::jsonb as hours_known, p.age_limit
            from public.visits v join public.places p on p.id = v.place_id
            left join public.areas a on a.id = p.area_id
           where v.user_id = ${viewer} and private.place_is_live(p.id) and private.is_going_out(p.category, p.subcategory)
           order by v.visit_date desc limit 12`,
  );
  return rows.map((r) => ({
    kind: "place" as const, id: r.id, name: r.name, area: r.area, category: r.category, startsAt: null,
    priceFromKes: r.price === null ? null : Math.round(Number(r.price) / 100), flags: placeFlags(r), match: null, facts: [], checkedAt: isoOf(r.lastVerified),
  }));
}

/** The viewer's personalisation switch: their latest answer, also when they have no taste profile (yet). A read that fails counts as off. */
async function personalisationOn(deps: Deps, viewer: string): Promise<boolean> {
  try {
    return (await deps.db.asUser(viewer, (tx) => readConsent(tx, viewer, "personalisation")))?.granted === true;
  } catch {
    return false;
  }
}

/** Tomorrow's feed time: noon in Nairobi (09:00 UTC) on the next city day. */
function tomorrowNoon(at: Date): Date {
  const d = new Date(at.getTime() + 3 * 3_600_000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 9, 0, 0));
}

/** Everyday places (category "other") and events that have started are not shown on Today (plan/17 F2, T25). */
export const shown = (c: TodayCard, at: Date): boolean =>
  c.kind === "place" ? c.category !== "other" : c.startsAt === null || new Date(c.startsAt).getTime() > at.getTime();

const dedupe = (cards: TodayCard[]): TodayCard[] => {
  const seen = new Set<string>();
  return cards.filter((c) => (seen.has(`${c.kind}:${c.id}`) ? false : (seen.add(`${c.kind}:${c.id}`), true)));
};

export const todayHandlers: Handlers = {
  getToday: handler("getToday", async ({ deps, auth, query: q, c }): Promise<TodayResponse> => {
    const viewer = auth?.userId ?? null;
    const young = await leaveOut18(deps, viewer, c);
    const at = q.at ? new Date(q.at) : new Date();
    const plan = todayPlan(at, q.chip as TodayChip | undefined);
    const switches = await viewerSwitches(deps.db, viewer);
    // Personal rows (visited, want to go) need a signed-in person whose personalisation answer is yes. No answer is no.
    const personal = viewer !== null && (await personalisationOn(deps, viewer));
    const pos = gateWhere({ lat: q.lat, lng: q.lng, pointFrom: q.pointFrom }, switches);
    const where = { city: q.city, areaId: q.areaId, ...(pos.lat !== undefined && pos.lng !== undefined ? { lat: pos.lat, lng: pos.lng, pointFrom: q.pointFrom } : {}) };
    const base = { ...where, at: at.toISOString(), page: 0, pageSize: 20 };
    const eventsFeed = plan.chip === "weekend" ? "this_weekend" : "events_tonight";
    const eventsAt = plan.chip === "tomorrow" ? tomorrowNoon(at).toISOString() : at.toISOString();

    const [city] = await deps.db.asCaller(viewer, (tx) => tx<{ id: string }[]>`select id from public.cities where slug = ${q.city ?? "nairobi"}`);
    if (!city) throw notFound("We don't know that city.");

    const want = new Set<TodayRowKey>(plan.rows);
    if (plan.chip !== "late" && plan.chip !== "right_now") want.delete("right_now");
    const advisories = new Map<string, TodayResponse["advisories"][number]>();
    const note = (a?: TodayResponse["advisories"]) => a?.forEach((x) => advisories.set(x.id, x));

    // Each source is read once and fails alone: a row that could not be read says so, the others show.
    const safe = async <T>(fn: () => Promise<T>): Promise<{ ok: true; v: T } | { ok: false }> => {
      try { return { ok: true, v: await fn() }; } catch (e) {
        deps.log.warn("today: a source was not read", { error: e instanceof Error ? e.name : "unknown" });
        return { ok: false };
      }
    };
    const feed = (name: Parameters<typeof feedFor>[2], over: Record<string, unknown> = {}) =>
      safe(async () => { const f = await feedFor(deps, viewer, name, { ...base, ...over } as never, young); note(f.advisories); return f.items as unknown as FeedItem[]; });

    // Read first: with the hourly run switched off, its old lists are not read as trends at all.
    const trendRun = await safe(() => trendState(deps, city.id));
    const paused = trendRun.ok && trendRun.v.paused;
    const noTrends = Promise.resolve({ ok: true as const, v: [] as Awaited<ReturnType<typeof trendingFeed>> });

    const [nearby, forYou, rightNow, events, trendPlaces, trendEvents, visited, saved] = await Promise.all([
      feed("nearby"),
      want.has("picks") ? feed("for_you") : Promise.resolve({ ok: true as const, v: [] as FeedItem[] }),
      want.has("right_now") ? feed("right_now") : Promise.resolve({ ok: true as const, v: [] as FeedItem[] }),
      want.has("whats_on") ? feed(eventsFeed, { at: eventsAt }) : Promise.resolve({ ok: true as const, v: [] as FeedItem[] }),
      paused ? noTrends : safe(() => trendingFeed(deps, viewer, city.id, "place", 12, young)),
      paused ? noTrends : safe(() => trendingFeed(deps, viewer, city.id, "event", 12, young)),
      personal && viewer && want.has("visited") ? safe(() => mine(deps, viewer, "visited")) : Promise.resolve({ ok: true as const, v: [] as TodayCard[] }),
      personal && viewer && want.has("want_to_go") ? safe(() => mine(deps, viewer, "want_to_go")) : Promise.resolve({ ok: true as const, v: [] as TodayCard[] }),
    ]);

    const itemOf = new Map<string, FeedItem>();
    for (const r of [nearby, forYou, rightNow, events]) if (r.ok) for (const it of r.v) itemOf.set(`${it.kind}:${it.id}`, it);

    // Trending rows read the published list (real counts). A card the engine also ranked keeps its match.
    type Trend = { kind: "place" | "event"; isNew: boolean; reasons: { signal: string; count: number }[]; place: { id: string; name: string; category: string; pricePerHeadMinor: number | null; status: string } | null; event: { id: string; title: string; category: string; startsAt: string; priceFromMinor: number | null; status: string; label: string; lastChecked: string | null } | null };
    const checks = new Map<string, { lastVerified: Date | null; hoursKnown: boolean; ageLimit: number | null }>();
    const eventAges = new Map<string, number | null>();
    const trendCard = (t: Trend): TodayCard | null => {
      const id = t.place?.id ?? t.event?.id;
      if (!id) return null;
      const ranked = itemOf.get(`${t.kind}:${id}`);
      // A picked area: a published trend card stays only if its place is in that area. An event's area is
      // not on the trend card, so it stays only when the area-filtered feeds also ranked it.
      if (q.areaId && !ranked && !(t.place && (t.place as { areaId?: string | null }).areaId === q.areaId)) return null;
      const facts = factLines(t.reasons);
      if (ranked) return cardFromFeed(ranked, facts);
      // Not in the ranked pages: shown only with the real counts and no match score.
      if (t.place) return { kind: "place", id, name: t.place.name, area: null, category: t.place.category, startsAt: null, priceFromKes: t.place.pricePerHeadMinor === null ? null : Math.round(t.place.pricePerHeadMinor / 100), flags: placeFlags({ status: t.place.status, hoursKnown: checks.get(id)?.hoursKnown, ageLimit: checks.get(id)?.ageLimit }), match: null, facts, checkedAt: isoOf(checks.get(id)?.lastVerified) };
      const e = t.event!;
      return { kind: "event", id, name: e.title, area: null, category: e.category, startsAt: e.startsAt, priceFromKes: e.priceFromMinor === null ? null : Math.round(e.priceFromMinor / 100), flags: eventFlags({ ...e, ageLimit: eventAges.get(id) }), match: null, facts, checkedAt: isoOf(e.lastChecked) };
    };
    const trends: Trend[] = [...(trendPlaces.ok ? (trendPlaces.v as unknown as Trend[]) : []), ...(trendEvents.ok ? (trendEvents.v as unknown as Trend[]) : [])];

    // When each trending place was last checked, and whether we hold its hours: the trending list carries neither.
    const placeIds = trends.flatMap((t) => (t.place && !itemOf.has(`place:${t.place.id}`) ? [t.place.id] : []));
    if (placeIds.length) {
      const got = await safe(() => deps.db.asCaller(viewer, (tx) => tx<{ id: string; lastVerified: Date | null; hoursKnown: boolean; ageLimit: number | null }[]>`
        select id, last_verified, coalesce(hours, '{}'::jsonb) <> '{}'::jsonb as hours_known, age_limit from public.places where id = any(${placeIds}::uuid[])`));
      if (got.ok) for (const r of got.v) checks.set(r.id, r);
    }
    // The stricter age limit of the event and its venue, as the ranking flags it.
    const eventIds = trends.flatMap((t) => (t.event && !itemOf.has(`event:${t.event.id}`) ? [t.event.id] : []));
    if (eventIds.length) {
      const got = await safe(() => deps.db.asCaller(viewer, (tx) => tx<{ id: string; ageLimit: number | null }[]>`
        select e.id, greatest(e.age_limit, p.age_limit) as age_limit
          from public.events e left join public.places p on p.id = e.place_id where e.id = any(${eventIds}::uuid[])`));
      if (got.ok) for (const r of got.v) eventAges.set(r.id, r.ageLimit);
    }

    const fromFeed = (r: { ok: boolean; v?: FeedItem[] }) => dedupe(((r.ok ? r.v : []) ?? []).map((i) => cardFromFeed(i)).filter((c): c is TodayCard => !!c));

    const reliable = dedupe(
      [...(nearby.ok ? nearby.v : []), ...(forYou.ok ? forYou.v : []), ...(rightNow.ok ? rightNow.v : [])]
        .filter((i) => i.kind === "place" && isReliable(num(i.display.rating), num(i.display.take_count)))
        .sort((a, b) => (num(b.display.rating) ?? 0) - (num(a.display.rating) ?? 0) || (num(b.display.take_count) ?? 0) - (num(a.display.take_count) ?? 0))
        .map((i) => cardFromFeed(i, [`${num(i.display.rating)} stars from ${num(i.display.take_count)} Takes`]))
        .filter((c): c is TodayCard => !!c),
    ).slice(0, 12);

    const rowOf = (key: TodayRowKey): { cards: TodayCard[]; failed: boolean } => {
      switch (key) {
        case "right_now": return { cards: fromFeed(rightNow), failed: !rightNow.ok };
        case "whats_on": return { cards: fromFeed(events), failed: !events.ok };
        case "picks": return { cards: fromFeed(forYou).slice(0, 12), failed: !forYou.ok };
        case "trending_near": return { cards: dedupe(trends.filter((t) => t.kind === "place").map(trendCard).filter((c): c is TodayCard => !!c)).slice(0, 12), failed: !trendPlaces.ok };
        case "social": return { cards: dedupe(trends.filter((t) => t.reasons.some((r) => r.signal === "buzz_mention" && r.count > 0)).map(trendCard).filter((c): c is TodayCard => !!c)).slice(0, 12), failed: !trendPlaces.ok && !trendEvents.ok };
        case "new_rising": return { cards: dedupe(trends.filter((t) => t.isNew).map(trendCard).filter((c): c is TodayCard => !!c)).slice(0, 12), failed: !trendPlaces.ok && !trendEvents.ok };
        // Without `nearby` the read was partial: with too few cards left to tell a quiet area from an unread
        // one, the row holds none and says failed, so no area is called quiet.
        case "reliable": {
          const unread = !nearby.ok && (!forYou.ok || reliable.filter((c) => shown(c, at)).length < QUIET_AREA_CARDS);
          return { cards: unread ? [] : reliable, failed: unread };
        }
        case "visited": return { cards: visited.ok ? visited.v : [], failed: !visited.ok };
        case "want_to_go": return { cards: saved.ok ? saved.v : [], failed: !saved.ok };
      }
    };

    const rows: TodayRow[] = plan.rows.filter((k) => want.has(k)).map((key) => {
      const { cards: all, failed } = rowOf(key);
      const cards = all.filter((c) => shown(c, at) && !(young && flaggedAdult(c.flags)));
      const mineRow = key === "visited" || key === "want_to_go";
      const offTrend = paused && (key === "trending_near" || key === "social" || key === "new_rising");
      const empty = cards.length > 0 ? null : offTrend ? TRENDS_PAUSED_EMPTY : mineRow && !viewer ? "Sign in to see this row." : mineRow && !personal ? "Turn on personalisation in Settings to see this row." : EMPTY[key];
      return { key, title: TODAY_ROW_TITLES[key], cards, empty: failed ? null : empty, failed };
    });

    return {
      at: at.toISOString(),
      chip: plan.chip,
      chips: plan.chips,
      rows,
      advisories: [...advisories.values()],
      usedPosition: pos.lat !== undefined && q.pointFrom !== "area" && q.pointFrom !== "map_pick",
      personal,
      // Left out when it could not be read: the screens then claim nothing about the trend run.
      ...(trendRun.ok ? { trends: trendRun.v } : {}),
    };
  }),
};
