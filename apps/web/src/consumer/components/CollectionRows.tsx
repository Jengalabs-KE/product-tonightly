// A collection's places and events, drawn with the same cards as the rest of the site. The feed
// sends a bag of display facts per row; a fact that is missing is left off, never made up.
import { Section } from "./Section";
import { EventTile, PlaceTile, type EventCardData, type PlaceCardData } from "./cards";
import type { Row } from "../lib/collections";
import { CardGrow } from "../../../app/(consumer)/explore/CardGrow";

const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" ? v : null);

function place({ id, display: d }: Row) {
  return (
    <PlaceTile
      key={id}
      area={text(d.area)}
      place={{
        id,
        name: text(d.name) ?? "Unnamed place",
        category: (text(d.category) ?? "other") as PlaceCardData["category"],
        subcategory: text(d.subcategory),
        status: (text(d.status) ?? "unverified") as PlaceCardData["status"],
        isClaimed: d.is_claimed === true,
        pricePerHeadMinor: num(d.price_per_head_minor),
        currency: text(d.currency),
        priceBand: num(d.price_band),
        // The feed measures from the city centre for a visitor with no position, so no distance here.
        distanceM: null,
      }}
    />
  );
}

function event({ id, display: d }: Row, now: Date) {
  return (
    <EventTile
      key={id}
      now={now}
      where={[text(d.venue), text(d.area)].filter(Boolean).join(" · ") || undefined}
      event={{
        id,
        title: text(d.title) ?? "Untitled event",
        startsAt: text(d.starts_at) ?? now.toISOString(),
        category: (text(d.category) ?? "events") as EventCardData["category"],
        priceFromMinor: num(d.price_from_minor),
        currency: text(d.currency),
        status: (text(d.status) ?? "scheduled") as EventCardData["status"],
        label: (text(d.label) ?? "unconfirmed") as EventCardData["label"],
        lastChecked: text(d.checked_at),
        venueText: text(d.venue),
      }}
    />
  );
}

export function CollectionRows({ rows, now }: { rows: Row[]; now: Date }) {
  // Soonest first; places keep the feed's order.
  const events = rows
    .filter((r) => r.kind === "event")
    .sort((a, b) => String(a.display.starts_at).localeCompare(String(b.display.starts_at)));
  const places = rows.filter((r) => r.kind === "place");
  return (
    <>
      {events.length ? (
        <Section id="events" title="Events" icon="ticket">
          <div className="c-grid">{events.map((r) => event(r, now))}</div>
        </Section>
      ) : null}
      {places.length ? (
        <Section id="places" title="Places">
          <div className="c-grid">{places.map(place)}</div>
        </Section>
      ) : null}
      <CardGrow />
    </>
  );
}
