/**
 * One card model for every list on the hub screens, built from either a B25 feed or search row or
 * a contracts place or event card. Every card carries its source and when it was checked
 * (B13 "done": every card shows source and "checked"), and every flag in words.
 */
import { isPlaceStale, type ResponseOf } from "@tonightly/contracts";

type ContractPlace = ResponseOf<"searchPlaces">["places"][number];
type ContractEvent = ResponseOf<"listEvents">["events"][number];
import type { ArtKind } from "@tonightly/ui-native";
import type { FeedItem, SearchResult } from "./routes";
import { agoText, plainTimes, whenText, shortDate } from "./time";
import {
  artFor, artVariant, brandWords, categoryWord, checked, distanceText, eventPrice, flagBadges, humanise, money, priceText,
  ratingText, sourceWords, travelText, type BadgeSpec, type Checked,
} from "./words";

type Base = {
  /** Unique within a list (a deal and its place share a place ID). */
  key: string;
  id: string;
  art: ArtKind;
  artVariant: number;
  badges: BadgeSpec[];
  flags: string[];
  source: string;
  checked: Checked;
};

export type PlaceItem = Base & {
  kind: "place";
  name: string;
  /** "Cocktail bar · Westlands · KSh 2,750 a head". */
  meta: string;
  area: string | null;
  travel: string | null;
  /** Open by the hours we hold; `hoursStale` when no person or venue checked them in the last 7 days. */
  openNow: boolean | null;
  hoursStale: boolean;
  rating: string | null;
  isNew: boolean;
  claimed: boolean;
  lat: number | null;
  lng: number | null;
  noLiveInfo: boolean;
  why: string | null;
  match: CardMatch | null;
  priceShort: string | null;
};

export type EventItem = Base & {
  kind: "event";
  title: string;
  when: string;
  where: string;
  price: string;
  label: "verified" | "found" | "unconfirmed";
  placeId: string | null;
  ticketUrl: string | null;
  lat: number | null;
  lng: number | null;
  startsAt: string;
  match: CardMatch | null;
};

export type DealItem = Base & { kind: "deal"; placeId: string | null; title: string; place: string; meta: string; until: string | null; terms: string | null };
export type ListItem = Base & { kind: "list"; title: string; count: number | null; events: number | null; occasion: string | null; curated: boolean };

/** "10 places", "4 events" or both: a collection holds places, events or a mix. */
export function listCountText(item: ListItem): string | null {
  const n = (v: number | null, word: string) => (v ? `${v} ${word}${v === 1 ? "" : "s"}` : null);
  const parts = [n(item.count, "place"), n(item.events, "event")].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
export type TakeItem = Base & {
  kind: "take" | "visit";
  author: string;
  authorId: string | null;
  placeId: string | null;
  eventId: string | null;
  target: string;
  text: string | null;
  overall: number | null;
  verified: boolean;
  tags: string[];
};

export type HubItem = PlaceItem | EventItem | DealItem | ListItem | TakeItem;

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The suggestion engine's score and reason on a place or event card (T23). Null parts are not drawn. */
export type CardMatch = { percent: number | null; reason: string | null };

/**
 * The feed row's `match`, as far as its own data supports it. The percentage needs a personal taste
 * signal: without one it is mostly the engine's middling stand-ins, not a match with this person.
 * A reason that is only the category word says nothing the card does not, so it is left out.
 */
export function cardMatch(match: unknown, category: string | null): CardMatch | null {
  if (!match || typeof match !== "object") return null;
  const m = match as { score?: unknown; reason?: unknown; signals?: { taste?: unknown } | null };
  const score = num(m.score);
  const percent = score !== null && score >= 0 && score <= 1 && num(m.signals?.taste) !== null ? Math.round(score * 100) : null;
  const words = plainTimes(str(m.reason)?.trim() ?? "") || null;
  const reason = words && words.toLowerCase() !== (category ?? "other").toLowerCase() ? words : null;
  return percent === null && reason === null ? null : { percent, reason };
}

/**
 * Off until the owner decides what the percentage means: the engine's raw score tops out near 60%
 * on feeds. While off, cards show the reason line only.
 */
export const SHOW_MATCH_PERCENT: boolean = false;

/** The reason line; with the percentage on, "62% match · 0.8 km away · open now", or the part there is. */
export function matchText(match: CardMatch | null, showPercent: boolean = SHOW_MATCH_PERCENT): string | null {
  if (!match) return null;
  return [!showPercent || match.percent === null ? null : `${match.percent}% match`, match.reason].filter(Boolean).join(" · ") || null;
}

/** Any kind of space counts as one: prices and times are written with ones that do not break. */
const plain = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim().replace(/^(in|about|from|starts|under)\s+/, "").trim();

/**
 * The reason without what the card already says (F7): "CBD · starts 6:30pm · from KSh 1,300" beside a card that shows the
 * area, the time and the price says nothing new. `said`: the card's own lines. Nothing left: null.
 */
export function newInReason(reason: string | null, said: ReadonlyArray<string | null | undefined>): string | null {
  if (!reason) return null;
  const parts = said.flatMap((s) => (s ?? "").split(/\s·\s|\s?–\s?/)).map(plain).filter(Boolean);
  const left = reason.split(/\s·\s/).filter((p) => !parts.some((s) => s === plain(p)));
  return left.join(" · ") || null;
}

/** Words for why a card is here, from the feed's `reason`. */
function whyText(reason: Record<string, unknown> | undefined): string | null {
  if (!reason) return null;
  if (reason.change === "new_place" || reason.change === "new_event") return `New this week${reason.confirmed_by_team ? ", confirmed by our team" : ""}`;
  if (reason.change === "new_menu") return "New menu this week";
  if (reason.change === "new_chef") return "New chef this week";
  if (reason.opens_on && typeof reason.opens_on === "string") return `Opens ${shortDate(reason.opens_on)} (date may change)`;
  if (reason.why === "close_friend") return "From a close friend";
  if (reason.curated) return "In one of our collections";
  return null;
}

function place(row: { id: string; flags: string[]; display: Record<string, unknown>; reason?: Record<string, unknown>; match?: unknown }, now: Date): PlaceItem {
  const d = row.display;
  const name = str(d.name) ?? "A place";
  const category = str(d.category);
  const sub = str(d.subcategory);
  const area = str(d.area);
  const price = priceText({ pricePerHeadMinor: num(d.price_per_head_minor), priceBand: num(d.price_band), currency: str(d.currency) });
  const rating = num(d.rating);
  const why = whyText(row.reason);
  // The "Opens 9 Dec (date may change)" line already says it: no second badge.
  const badges = flagBadges(row.reason?.opens_on ? row.flags.filter((f) => f !== "date_may_change") : row.flags);
  if (d.is_new === true) badges.unshift({ text: "New", tone: "new" });
  return {
    kind: "place",
    key: `place:${row.id}`,
    id: row.id,
    name,
    meta: [categoryWord(category, sub), area, price].filter(Boolean).join(" · "),
    area,
    travel: travelText(d),
    // Only a place that is open for business can be "open now" (not opening soon or closed for now).
    openNow: typeof d.open_now === "boolean" && (d.status === undefined || d.status === "open") ? d.open_now : null,
    hoursStale: isPlaceStale(str(d.verified_at), now),
    rating: rating !== null ? ratingText(rating) : null,
    isNew: d.is_new === true,
    claimed: d.is_claimed === true,
    lat: num(d.lat),
    lng: num(d.lng),
    noLiveInfo: row.flags.includes("no_live_info"),
    why,
    match: cardMatch(row.match, category),
    priceShort: money(num(d.price_per_head_minor), str(d.currency)),
    art: artFor(category, sub),
    artVariant: artVariant(row.id),
    badges,
    flags: row.flags,
    source: sourceWords(str(d.source)),
    checked: placeCheck(d, now),
  };
}

/**
 * U30: "Checked" only for a check by a person or the venue (`verified_at`). `checked_at` falls back to
 * the last time an import saw the row, which is said as that.
 */
function placeCheck(d: Record<string, unknown>, now: Date): Checked {
  const verified = str(d.verified_at);
  if (verified) return checked(verified, "place", now);
  const seen = str(d.checked_at);
  if (!seen || Number.isNaN(Date.parse(seen))) return checked(null, "place", now);
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" }).format(new Date(seen));
  return { text: `Not checked yet · seen in a source ${day}`, stale: true };
}

const LABEL_SOURCE = { verified: "Organiser not named", found: "A public page", unconfirmed: "Not confirmed yet" } as const;

function event(row: { id: string; flags: string[]; display: Record<string, unknown>; match?: unknown }, now: Date): EventItem {
  const d = row.display;
  const label = d.label === "verified" || d.label === "found" ? d.label : "unconfirmed";
  const startsAt = str(d.starts_at) ?? now.toISOString();
  const venue = str(d.venue);
  const area = str(d.area);
  const organiser = str(d.organiser);
  const proof = checked(str(d.checked_at), "event", now);
  return {
    kind: "event",
    key: `event:${row.id}`,
    id: row.id,
    title: str(d.title) ?? "An event",
    when: whenText(startsAt, str(d.ends_at), now, str(d.time_zone) ?? undefined),
    where: [venue, area].filter(Boolean).join(" · ") || "Venue to be confirmed",
    price: eventPrice(num(d.price_from_minor), str(d.currency)),
    label,
    placeId: str(d.place_id),
    ticketUrl: str(d.ticket_url),
    lat: num(d.lat),
    lng: num(d.lng),
    startsAt,
    match: cardMatch(row.match, str(d.category)),
    // From the category only, so the card and the event page draw the same picture.
    art: artFor(str(d.category), null),
    artVariant: artVariant(row.id),
    // "Not re-checked" says the same as an amber "Checked 3 days ago": show it once.
    badges: flagBadges(proof.stale ? row.flags.filter((f) => f !== "not_rechecked") : row.flags),
    flags: row.flags,
    // The trust label says how sure we are; the source line names who it came from.
    source: organiser ? brandWords(organiser) : LABEL_SOURCE[label],
    checked: proof,
  };
}

function deal(row: { id: string; flags: string[]; display: Record<string, unknown> }, now: Date): DealItem {
  const d = row.display;
  const until = str(d.valid_to);
  const proof = checked(str(d.checked_at), "deal", now);
  const badges = flagBadges(row.flags);
  // An offer not re-checked in a week may be over: say so rather than call it live.
  if (proof.stale) badges.push({ text: "Offer may have ended", tone: "warning", icon: "warning" });
  return {
    kind: "deal",
    key: `deal:${row.id}`,
    id: row.id,
    placeId: str(d.place_id),
    title: str(d.deal_title) ?? str(d.terms) ?? "An offer",
    place: str(d.name) ?? "A place",
    meta: [str(d.name), str(d.area)].filter(Boolean).join(" · "),
    terms: str(d.terms),
    until,
    art: artFor(str(d.category), str(d.subcategory)),
    artVariant: artVariant(row.id),
    badges,
    flags: row.flags,
    source: sourceWords(str(d.source)),
    checked: proof,
  };
}

function list(row: { id: string; flags: string[]; display: Record<string, unknown> }, now: Date): ListItem {
  const d = row.display;
  const curated = d.kind === "curated";
  return {
    kind: "list",
    key: `list:${row.id}`,
    id: row.id,
    title: str(d.title) ?? "A list",
    count: num(d.places),
    events: num(d.events),
    occasion: str(d.occasion),
    curated,
    art: artFor(str(d.occasion), null),
    artVariant: artVariant(row.id),
    badges: flagBadges(row.flags),
    flags: row.flags,
    source: curated ? "Picked by the Plansy team" : "A member's public list",
    // A list is not "checked": each place in it carries its own check. Say when it changed, neutrally.
    checked: str(d.updated_at) ? { text: agoText(str(d.updated_at)!, now, "Updated"), stale: false, neutral: true } : { text: `${num(d.events) && !num(d.places) ? "Events" : "Places"} checked one by one`, stale: false, neutral: true },
  };
}

function take(row: { id: string; kind: string; flags: string[]; display: Record<string, unknown>; reason?: Record<string, unknown> }, now: Date): TakeItem {
  const d = row.display;
  const verification = str(d.verification);
  const posted = str(d.posted_at) ?? str(d.visited_on);
  return {
    kind: row.kind === "visit" ? "visit" : "take",
    key: `${row.kind}:${row.id}`,
    id: row.id,
    author: str(d.author) ?? "A friend",
    authorId: str(d.author_id),
    placeId: str(d.place_id),
    eventId: str(d.event_id),
    target: str(d.place) ?? str(d.event) ?? "a place",
    text: str(d.text),
    overall: num(d.overall),
    verified: verification === "v1" || verification === "v2" || verification === "v3",
    tags: Array.isArray(d.tags) ? d.tags.filter((t): t is string => typeof t === "string").map(humanise) : [],
    art: artFor(null, str(d.place)),
    artVariant: artVariant(row.id),
    badges: flagBadges(row.flags),
    flags: row.flags,
    // Someone who follows nobody sees trusted locals, not friends (B25 cold start).
    source: row.reason?.why === "people_with_your_taste" ? (row.kind === "visit" ? "A trusted local's visit" : "A trusted local's Take") : row.kind === "visit" ? "A friend's visit" : "A friend's Take",
    checked: posted ? { text: agoText(posted, now, "Posted"), stale: false, neutral: true } : { text: "Date not shown", stale: false, neutral: true },
  };
}

/** A B25 feed or search row as a card. Unknown kinds are dropped (a newer API, an older app). */
export function fromRanking(row: FeedItem | SearchResult, now: Date = new Date()): HubItem | null {
  const r = { id: row.id, kind: row.kind, flags: Array.isArray(row.flags) ? row.flags : [], display: (row.display ?? {}) as Record<string, unknown>, reason: (row as FeedItem).reason, match: (row as { match?: unknown }).match };
  switch (r.kind) {
    case "place": return place(r, now);
    case "event": return event(r, now);
    case "deal": return deal(r, now);
    case "list": return list(r, now);
    case "take":
    case "visit": return take(r, now);
    default: return null;
  }
}

/** A contracts place card (GET /places). It carries no checked date or source yet (B09 request). */
/** A place's status as B25's flag words, so the basic lists say "Closed for now" too. */
export function placeStatusFlags(status: string): string[] {
  if (status === "closed_temporarily" || status === "opening_soon") return [status];
  if (status === "closed_permanently") return ["closed_permanently"];
  return [];
}

export function fromContractPlace(p: ContractPlace, now: Date = new Date(), areaName?: string | null): PlaceItem {
  return place({
    id: p.id,
    flags: placeStatusFlags(p.status),
    display: {
      name: p.name, category: p.category, subcategory: p.subcategory, area: areaName ?? undefined,
      price_per_head_minor: p.pricePerHeadMinor, price_band: p.priceBand, currency: p.currency,
      lat: p.location.lat, lng: p.location.lng, is_claimed: p.isClaimed,
      // A place card from GET /places has no checked date or source yet: it says so.
      source: null, checked_at: null,
    },
  }, now);
}

/** A contracts event card (GET /events). */
export function fromContractEvent(e: ContractEvent, now: Date = new Date(), venueName?: string | null): EventItem {
  return event({
    id: e.id,
    flags: [
      ["sold_out", "postponed", "moved", "expected", "cancelled"].includes(e.status) ? e.status : null,
      e.label === "unconfirmed" ? "unconfirmed" : null,
    ].filter((x): x is string => !!x),
    display: {
      title: e.title, category: e.category, starts_at: e.startsAt, ends_at: e.endsAt, venue: venueName ?? e.venueText,
      place_id: e.placeId, price_from_minor: e.priceFromMinor, currency: e.currency, status: e.status, label: e.label,
      checked_at: e.lastChecked, organiser: e.organiserName,
    },
  }, now);
}

/** Distance for a contracts place card (it has metres, not minutes). */
export function withDistance(item: PlaceItem, metres: number | null): PlaceItem {
  return { ...item, travel: distanceText(metres) };
}

/** A list's id and recycling kind for a card: a Take row is never reused as a place row. */
export const itemKey = (i: HubItem) => i.key;
export const itemKind = (i: HubItem) => i.kind;
