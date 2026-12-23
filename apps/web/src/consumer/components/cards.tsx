// Place and event cards from the API's card shapes, drawn with the kit's cards.
// Every card carries its trust label and a freshness line (docs/product/11 design notes).
import { isMadeUpVenueName, isPlaceStale, MADE_UP_VENUE, type ResponseOf } from "@tonightly/contracts";
import { Badge, EventCard, Freshness, PlaceCard, TrustLabel } from "@tonightly/ui-web";
import { artFor, artVariant, distance, eventHref, freshness, joinMeta, kindLabel, money, placeHref, priceLine, whenLabel } from "../lib/format";

export type PlaceCardData = ResponseOf<"searchPlaces">["places"][number];
export type EventCardData = ResponseOf<"listEvents">["events"][number];

/** Just what a tile draws, so a row from a feed can be shown too. */
export type PlaceTileData = Pick<PlaceCardData, "id" | "name" | "category" | "subcategory" | "status" | "isClaimed" | "pricePerHeadMinor" | "currency" | "priceBand" | "distanceM">;
export type EventTileData = Pick<EventCardData, "id" | "title" | "startsAt" | "category" | "priceFromMinor" | "currency" | "status" | "label" | "lastChecked" | "venueText">;

export function PlaceTile({ place, area, why, width = "auto", footerExtra }: { place: PlaceTileData; area?: string | null; why?: string; width?: number | string; footerExtra?: React.ReactNode }) {
  const closed = place.status === "closed_permanently" ? "Closed" : place.status === "closed_temporarily" ? "Closed for now" : null;
  const price = priceLine(place);
  return (
    <PlaceCard
      name={place.name}
      meta={joinMeta([kindLabel(place.category, place.subcategory), area, price, distance(place.distanceM)])}
      art={artFor(place.category, place.subcategory)}
      artVariant={artVariant(place.id)}
      href={placeHref(place)}
      width={width}
      why={why}
      badges={
        <span className="c-wrap-row" style={{ gap: 6 }}>
          {closed ? <Badge tone="warning" icon="warning">{closed}</Badge> : null}
          {isMadeUpVenueName(place.name) ? <Badge tone="new">{MADE_UP_VENUE}</Badge> : null}
          {place.isClaimed ? <TrustLabel kind="claimed" /> : null}
          {place.status === "opening_soon" ? <Badge tone="new">Opening soon</Badge> : null}
        </span>
      }
      footer={
        <span className="c-wrap-row" style={{ justifyContent: "space-between" }}>
          <TrustLabel kind={place.status === "unverified" ? "unconfirmed" : "found"} />
          {footerExtra}
        </span>
      }
    />
  );
}

export function EventTile({ event, now, where, width = "auto" }: { event: EventTileData; now: Date; where?: string; width?: number | string }) {
  const f = freshness(event.lastChecked, "event", now);
  const price = event.priceFromMinor === 0 ? "Free entry" : money(event.priceFromMinor, event.currency) ? `From ${money(event.priceFromMinor, event.currency)}` : "Price not listed";
  const status =
    event.status === "sold_out" ? <Badge tone="warning">Sold out</Badge>
    : event.status === "cancelled" ? <Badge tone="error">Cancelled</Badge>
    : event.status === "postponed" ? <Badge tone="warning">Postponed</Badge>
    : event.status === "moved" ? <Badge tone="warning">Moved</Badge>
    : null;
  return (
    <EventCard
      when={whenLabel(event.startsAt, now)}
      name={event.title}
      where={where ?? event.venueText ?? kindLabel(event.category, null)}
      price={price}
      art={artFor(event.category, null)}
      artVariant={artVariant(event.id)}
      href={eventHref(event)}
      checked={f.text}
      stale={f.stale}
      width={width}
      badges={<span className="c-wrap-row" style={{ gap: 6 }}><TrustLabel kind={event.label} />{status}</span>}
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
