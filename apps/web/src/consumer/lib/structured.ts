// schema.org structured data for place and event pages (search engines read it as JSON-LD).
// Only facts we hold; no ratings until we have our own (we never re-publish another site's).
import { isPlaceStale, webLink, type ResponseOf } from "@tonightly/contracts";
import { dateKey, parseHours, specialDays } from "./hours";
import { safeHttpUrl } from "./safe-url";

type Place = ResponseOf<"getPlace">["place"];
type Event = ResponseOf<"getEvent">["event"];

const TYPE: Record<string, string> = {
  food: "Restaurant",
  drinks: "BarOrPub",
  nightlife: "NightClub",
  hospitality: "LodgingBusiness",
  wellness: "HealthAndBeautyBusiness",
  family: "EntertainmentBusiness",
  culture: "EntertainmentBusiness",
};
const DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** JSON for a <script> tag: "<" is escaped so a value can never close the tag. */
export function safeJson(v: unknown): string {
  return JSON.stringify(v).replaceAll("<", "\\u003c").replaceAll(String.fromCharCode(0x2028), "\\u2028").replaceAll(String.fromCharCode(0x2029), "\\u2029");
}

const hhmm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function placeJsonLd(p: Place, area: string | null, url: string, now: Date = new Date()): string {
  // Hours nobody checked in the last 7 days are not published as fact.
  const checked = !isPlaceStale(p.lastVerified, now) && !p.status.startsWith("closed");
  const week = checked ? parseHours(p.hours) : null;
  const special = checked ? specialDays(p.hours, dateKey(now)) : [];
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": TYPE[p.category] ?? "LocalBusiness",
    name: p.name,
    url,
    geo: { "@type": "GeoCoordinates", latitude: p.location.lat, longitude: p.location.lng },
    address: { "@type": "PostalAddress", streetAddress: p.address ?? undefined, addressLocality: area ?? "Nairobi", addressRegion: "Nairobi", addressCountry: "KE" },
  };
  if (p.description) data.description = p.description;
  if (p.phone && p.status !== "closed_permanently") data.telephone = p.phone;
  if (p.priceBand) data.priceRange = "$".repeat(p.priceBand);
  const site = safeHttpUrl(p.website);
  if (site) data.sameAs = [site];
  data.image = `${new URL(url).origin}/cards/place/${p.id}`;
  if (week)
    data.openingHoursSpecification = week.flatMap((d) =>
      d.ranges.map(([a, b]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: DAY[d.day], opens: hhmm(a), closes: hhmm(b) })),
    );
  if (special.length)
    data.specialOpeningHoursSpecification = special.flatMap((s) =>
      (s.ranges.length ? s.ranges : [[0, 0] as [number, number]]).map(([a, b]) => ({ "@type": "OpeningHoursSpecification", opens: hhmm(a), closes: hhmm(b), validFrom: s.date, validThrough: s.date })),
    );
  if (p.status === "closed_permanently") data.publicAccess = false;
  return safeJson(data);
}

const EVENT_STATUS: Record<string, string> = {
  scheduled: "https://schema.org/EventScheduled",
  expected: "https://schema.org/EventScheduled",
  sold_out: "https://schema.org/EventScheduled",
  cancelled: "https://schema.org/EventCancelled",
  postponed: "https://schema.org/EventPostponed",
  // Moved to another venue: still on, at the new place (EventRescheduled means a new date).
  moved: "https://schema.org/EventScheduled",
};

export function eventJsonLd(e: Event, venue: { name: string; address: string | null } | null, url: string): string {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    url,
    startDate: e.startsAt,
    endDate: e.endsAt ?? undefined,
    eventStatus: EVENT_STATUS[e.status] ?? "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: venue?.name ?? e.venueText ?? "Nairobi", address: { "@type": "PostalAddress", streetAddress: venue?.address ?? undefined, addressLocality: "Nairobi", addressCountry: "KE" } },
  };
  data.image = `${new URL(url).origin}/cards/event/${e.id}`;
  if (e.description) data.description = e.description;
  if (e.organiserName) data.organizer = { "@type": "Organization", name: e.organiserName };
  if (e.performers.length) data.performer = e.performers.map((name) => ({ "@type": "PerformingGroup", name }));
  if (e.priceFromMinor !== null)
    data.offers = {
      "@type": "Offer",
      price: (e.priceFromMinor / 100).toFixed(0),
      priceCurrency: e.currency ?? "KES",
      ...(e.status === "sold_out" ? { availability: "https://schema.org/SoldOut" } : {}),
      url: webLink(e.ticketUrl) ?? url,
    };
  return safeJson(data);
}
