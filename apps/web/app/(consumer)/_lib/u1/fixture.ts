// pu1: a MADE-UP fixture for the full-data screens (U1 board), until a live route serves trend counts and
// the source registry. Place names are the prototype's; no real venue, person, handle or number.
// Counts are counts only: the records have no room for who posted (TrendRecord is strict).
import { DataSourceList, TrendRecord, type DataSource } from "@tonightly/contracts";

const on = (s: Omit<DataSource, "state" | "lastOkAt">): DataSource => ({ ...s, state: "on", lastOkAt: null });

/** The registry, in the order the sources screen lists it. lastOkAt is filled in by loadU1. */
export const U1_REGISTRY: DataSource[] = DataSourceList.parse([
  on({ id: "overture", label: "Overture", gives: "Names, kinds and addresses", group: "Open maps", cadence: "weekly" }),
  on({ id: "openstreetmap", label: "OpenStreetMap", gives: "Names, kinds and addresses", group: "Open maps", cadence: "weekly" }),
  on({ id: "foursquare_open", label: "Foursquare open places", gives: "Names, kinds and addresses", group: "Open maps", cadence: "weekly" }),
  on({ id: "venue_site", label: "Venue sites", gives: "Hours, menus, prices and photos", group: "Venue sites and claimed pages", cadence: "weekly" }),
  on({ id: "venue_claim", label: "Claimed pages", gives: "Facts a venue fixes itself", group: "Venue sites and claimed pages", cadence: "weekly" }),
  on({ id: "gmaps_public", label: "Google Maps public pages", gives: "Ratings and how many", group: "Google Maps public pages", cadence: "weekly" }),
  on({ id: "ticket_seller", label: "Ticket and event pages", gives: "Events, times and ticket prices", group: "Ticket and event pages", cadence: "daily" }),
  on({ id: "tiktok_cc", label: "TikTok Creative Center", gives: "Public trend counts", group: "TikTok Creative Center", cadence: "hourly" }),
  on({ id: "instagram_public", label: "Instagram public counts", gives: "Public post counts that name a place", group: "Instagram public counts", cadence: "hourly" }),
  on({ id: "takes", label: "Takes on Plansy", gives: "Our own Takes, counted exactly", group: "Takes on Plansy", cadence: "hourly" }),
]);

const week = (n: number, last: number) => {
  // Seven days that add up to n, the last days busiest.
  const base = Math.floor(n / 10);
  const daily = [base, base, base, base, base, base, 0];
  daily[6] = n - base * 6;
  return { week: n, lastWeek: last, daily };
};

export const U1_TRENDS: TrendRecord[] = [
  { placeId: "u1-stage-nine", name: "Stage Nine Bar", kind: "Live music bar", area: "Westlands", counts: { tiktok_cc: week(70, 30), instagram_public: week(55, 30), takes: { week: 6 } }, newOnFeed: false },
  { placeId: "u1-mlima", name: "Mlima Rooftop", kind: "Rooftop bar", area: "Westlands", counts: { tiktok_cc: week(60, 50), instagram_public: week(42, 45), takes: { week: 4 } }, newOnFeed: false },
  { placeId: "u1-sauti", name: "Sauti Lounge", kind: "Lounge", area: "Kilimani", counts: { tiktok_cc: week(45, 40), instagram_public: week(28, 25), takes: { week: 2 } }, newOnFeed: false },
  { placeId: "u1-kona", name: "Kona Late", kind: "Late bar", area: "Westlands", counts: { tiktok_cc: week(31, 0), instagram_public: week(20, 0) }, newOnFeed: true },
  { placeId: "u1-chai", name: "Chai na Chapo", kind: "Cafe", area: "CBD", counts: { tiktok_cc: week(21, 18), instagram_public: week(12, 12), takes: { week: 3 } }, newOnFeed: false },
  { placeId: "u1-leaf", name: "Leaf Garden", kind: "Garden bar", area: "Karen", counts: { tiktok_cc: week(8, 9), instagram_public: week(6, 5), takes: { week: 1 } }, newOnFeed: false },
  { placeId: "u1-moto", name: "Moto Choma Garden", kind: "Nyama choma", area: "Karen", counts: { tiktok_cc: week(10, 10), instagram_public: week(5, 4) }, newOnFeed: false },
].map((t) => TrendRecord.parse(t));

/** The area chips on the trending feed. */
export const U1_AREAS = ["Westlands", "Karen"] as const;
