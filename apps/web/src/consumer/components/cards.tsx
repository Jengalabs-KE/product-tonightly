// Place and event cards from the API's card shapes, drawn with the kit's cards.
// One tag at most, only for something to know before you go; an event also says when it was last checked.
import { isMadeUpVenueName, isPlaceStale, MADE_UP_VENUE, type ResponseOf } from "@tonightly/contracts";
import { Badge, EventCard, Freshness, PlaceCard, Text, type BadgeTone } from "@tonightly/ui-web";
import { artFor, artVariant, distance, eventHref, freshness, joinMeta, kindLabel, money, placeHref, priceLine, whenLabel } from "../lib/format";

export type PlaceCardData = ResponseOf<"searchPlaces">["places"][number];
export type EventCardData = ResponseOf<"listEvents">["events"][number];

/** Just what a tile draws, so a row from a feed can be shown too. */
export type PlaceTileData = Pick<PlaceCardData, "id" | "name" | "category" | "subcategory" | "status" | "isClaimed" | "pricePerHeadMinor" | "currency" | "priceBand" | "distanceM">;
export type EventTileData = Pick<EventCardData, "id" | "title" | "startsAt" | "category" | "priceFromMinor" | "currency" | "status" | "label" | "lastChecked" | "venueText">;

/** The one tag a card may carry, the strongest first: what you must know before you go, then what is new (spec rule 6). */
const TAGS: ReadonlyArray<[flag: string, tone: BadgeTone, words: string]> = [
  ["cancelled", "error", "Cancelled"],
  ["postponed", "warning", "Postponed"],
  ["sold_out", "warning", "Sold out"],
  ["moved", "warning", "Moved"],
  ["closed_permanently", "warning", "Closed"],
  ["closed_temporarily", "warning", "Closed for now"],
  ["unconfirmed", "warning", "Unconfirmed"],
  ["opening_soon", "new", "Opening soon"],
  ["made_up", "new", MADE_UP_VENUE],
];
const wordsOf = (flag: string): string => TAGS.find(([f]) => f === flag)?.[2] ?? flag;

/** The card's one tag, and the flags it leaves over: those are said in words under it, so no warning is lost. */
export function oneTag(flags: readonly (string | null | undefined | false)[]): { tag: React.ReactNode; rest: string[] } {
  const on = [...new Set(flags.filter((f): f is string => !!f))];
  const top = TAGS.find(([f]) => on.includes(f));
  if (!top) return { tag: null, rest: on };
  return { tag: <Badge tone={top[1]}>{top[2]}</Badge>, rest: on.filter((f) => f !== top[0]) };
}

/** Nothing can be bought for a night that is full or off, so its card names no price. */
export const noPrice = (flags: readonly string[]): boolean => ["sold_out", "cancelled", "postponed"].some((f) => flags.includes(f));

export function PlaceTile({ place, area, why, width = "auto", footerExtra }: { place: PlaceTileData; area?: string | null; why?: string; width?: number | string; footerExtra?: React.ReactNode }) {
  const price = priceLine(place);
  const { tag, rest } = oneTag([place.status === "open" ? null : place.status === "unverified" ? "unconfirmed" : place.status, isMadeUpVenueName(place.name) && "made_up"]);
  const more = rest.map(wordsOf).join(" · ");
  return (
    <PlaceCard
      name={place.name}
      meta={joinMeta([kindLabel(place.category, place.subcategory), area, price, distance(place.distanceM)])}
      art={artFor(place.category, place.subcategory)}
      artVariant={artVariant(place.id)}
      href={placeHref(place)}
      width={width}
      why={why}
      badges={tag}
      footer={more || footerExtra ? <span className="c-wrap-row" style={{ justifyContent: "space-between" }}>{more ? <Text variant="caption" color="muted">{more}</Text> : null}{footerExtra}</span> : null}
    />
  );
}

export function EventTile({ event, now, where, width = "auto" }: { event: EventTileData; now: Date; where?: string; width?: number | string }) {
  const f = freshness(event.lastChecked, "event", now);
  const price = event.priceFromMinor === 0 ? "Free entry" : money(event.priceFromMinor, event.currency) ? `From ${money(event.priceFromMinor, event.currency)}` : "Price not listed";
  const { tag, rest } = oneTag([["scheduled", "expected"].includes(event.status) ? null : event.status, event.label === "unconfirmed" && "unconfirmed"]);
  return (
    <EventCard
      when={whenLabel(event.startsAt, now)}
      name={event.title}
      where={joinMeta([where ?? event.venueText ?? kindLabel(event.category, null), ...rest.map(wordsOf)])}
      price={noPrice([event.status]) ? undefined : price}
      art={artFor(event.category, null)}
      artVariant={artVariant(event.id)}
      href={eventHref(event)}
      checked={f.text}
      stale={f.stale}
      width={width}
      badges={tag}
    />
  );
}

export function FreshLine({ at, kind, now }: { at: string | null; kind: "place" | "event"; now: Date }) {
  const f = freshness(at, kind, now);
  return <Freshness stale={f.stale} pill>{f.text}</Freshness>;
}

/** "5 Dec 2026": the calendar date of an instant in the city's time zone. */
function dateIn(at: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(new Date(at));
}

/**
 * The place page's check line (ps25, docs/product/23). "Checked <date>" only for a check by a person
 * or the venue (`lastVerified`); a date a source last listed the place (`lastSeen`) is not a check.
 * Stale after 7 days (the shared rule), or when never checked.
 */
export function placeChecked(
  p: { lastVerified: string | null; lastSeen: string | null },
  now: Date,
  timeZone = "Africa/Nairobi",
): { text: string; stale: boolean } {
  if (p.lastVerified) return { text: `Checked ${dateIn(p.lastVerified, timeZone)}`, stale: isPlaceStale(p.lastVerified, now) };
  if (p.lastSeen) return { text: `Not checked yet · seen in a source ${dateIn(p.lastSeen, timeZone)}`, stale: true };
  return { text: "Not checked yet", stale: true };
}

export function PlaceCheckedLine({ place, now, timeZone }: { place: { lastVerified: string | null; lastSeen: string | null }; now: Date; timeZone?: string }) {
  const f = placeChecked(place, now, timeZone);
  return <Freshness stale={f.stale} pill>{f.text}</Freshness>;
}
