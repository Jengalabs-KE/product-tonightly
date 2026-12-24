/**
 * pf24load: the 12 made-up venues of the friends' test, loaded and taken away by one command
 * (`src/made-up-venues.ts`).
 *
 * They are ordinary demo venues (pb5): the name ends "(demo)", which is the label every screen and
 * message shows, and `demo_venues` gives each one the script Tilly's booking agent answers from. They
 * have no number, site or picture, so nothing can be sent to them.
 *
 * Every function here runs inside one transaction of the caller's, as the service key.
 */
import type { Tx } from "../../../lib/db";
import { tillyBooking as TB } from "../../ask/agents";
import { changeBooking, COLUMNS, FINAL_STATES, type BookingRow } from "../self/routes";
import { loadAgentBooking, runAgentEvent } from "./store";

type Area = "westlands" | "kilimani" | "karen" | "cbd";

export interface MadeUpVenue {
  id: string;
  name: string;
  area: Area;
  category: "food" | "drinks";
  subcategory: string;
  script: TB.DemoScript;
  /** Where the search for a free spot starts. */
  near: { lat: number; lng: number };
}

/** The ids are fixed: they are how "take away" knows its own 12. Every name is invented. */
const venue = (
  n: number, name: string, area: Area, category: "food" | "drinks", subcategory: string, script: TB.DemoScript, lat: number, lng: number,
): MadeUpVenue => ({
  id: `6d616465-7570-4000-8000-0000000000${String(n).padStart(2, "0")}`,
  name: `${name} (demo)`, area, category, subcategory, script, near: { lat, lng },
});

export const MADE_UP_VENUES: readonly MadeUpVenue[] = [
  venue(1, "Vumbelo Kitchen", "westlands", "food", "Restaurant", "confirms", -1.2649, 36.8028),
  venue(2, "Quorrin Rooftop", "westlands", "drinks", "Rooftop bar", "confirms", -1.2672, 36.806),
  venue(3, "Zibanto Grill", "westlands", "food", "Grill", "counter", -1.2625, 36.8),
  venue(4, "Pelloway Table", "kilimani", "food", "Restaurant", "confirms", -1.2905, 36.784),
  venue(5, "Marrowick Bar", "kilimani", "drinks", "Bar", "confirms", -1.2925, 36.787),
  venue(6, "Tovelle Cafe", "kilimani", "food", "Cafe", "full", -1.288, 36.782),
  venue(7, "Jumbrik Choma Yard", "karen", "food", "Nyama choma", "confirms", -1.325, 36.718),
  venue(8, "Orrisway Lounge", "karen", "drinks", "Lounge", "asks_name", -1.3285, 36.7205),
  venue(9, "Fennoke House", "karen", "food", "Restaurant", "confirms", -1.3235, 36.718),
  venue(10, "Dovetta Terrace", "cbd", "drinks", "Terrace bar", "confirms", -1.2864, 36.8172),
  venue(11, "Luvanto Eatery", "cbd", "food", "Restaurant", "unsure", -1.284, 36.82),
  venue(12, "Kipwelli Taproom", "cbd", "drinks", "Taproom", "silent", -1.2885, 36.8215),
];

const IDS = MADE_UP_VENUES.map((v) => v.id);

/** No other place in the database may be this close to a made-up one. */
export const CLEAR_METRES = 30;

/** A refusal with a sentence for the person running the command. Nothing was changed. */
export class MadeUpRefusal extends Error {}

export type LoadOutcome = "added" | "already there" | "put back" | "moved off a real spot" | "left removed (staff took it down)";

/** Spots to try, nearest first: the start, then rings 40 m apart out to 600 m. */
function spotsAround({ lat, lng }: { lat: number; lng: number }): { lats: number[]; lngs: number[] } {
  const lats = [lat];
  const lngs = [lng];
  const degree = 111_320; // metres in a degree, at Nairobi's latitude close enough both ways
  for (let ring = 1; ring <= 15; ring++) {
    for (let i = 0; i < ring * 8; i++) {
      const a = (2 * Math.PI * i) / (ring * 8);
      lats.push(lat + (ring * 40 * Math.sin(a)) / degree);
      lngs.push(lng + (ring * 40 * Math.cos(a)) / degree);
    }
  }
  return { lats, lngs };
}

/** The first spot inside the venue's area with no other place near it, or null. */
async function freeSpot(tx: Tx, v: MadeUpVenue, areaId: string, from: { lat: number; lng: number }): Promise<{ lat: number; lng: number } | null> {
  const { lats, lngs } = spotsAround(from);
  const [spot] = await tx<{ lat: number; lng: number }[]>`
    select s.lat, s.lng
      from unnest(${lats}::float8[], ${lngs}::float8[]) with ordinality as s(lat, lng, n)
      join public.areas a on a.id = ${areaId}
     cross join lateral (select extensions.st_setsrid(extensions.st_makepoint(s.lng, s.lat), 4326)::extensions.geography as at) g
     where extensions.st_covers(a.polygon, g.at)
       and not exists (select 1 from public.places p where p.id <> ${v.id} and extensions.st_dwithin(p.location, g.at, ${CLEAR_METRES}))
     order by s.n limit 1`;
  return spot ?? null;
}

/** A name compared without its label, spaces or punctuation. */
const nameKey = (name: string) => name.replace(/\(demo\)\s*$/i, "").normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

async function refuseRealNames(tx: Tx): Promise<void> {
  const [clash] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.places p
     where not (p.id = any(${IDS}::uuid[]))
       and regexp_replace(lower(normalize(regexp_replace(p.name, '\\(demo\\)\\s*$', '', 'i'), NFKD)), '[^[:alnum:]]+', '', 'g')
           = any(${MADE_UP_VENUES.map((v) => nameKey(v.name))}::text[])`;
  if (clash!.n > 0)
    throw new MadeUpRefusal(`refusing: ${clash!.n} other place(s) in this database already carry one of the made-up names. Nothing was changed.`);
}

/** Adds what is missing of the 12. Running it again adds nothing. All or nothing. */
export async function loadMadeUpVenues(tx: Tx): Promise<{ venue: MadeUpVenue; outcome: LoadOutcome }[]> {
  await tx`select pg_advisory_xact_lock(hashtext('made_up_venues'))`;
  const areas = await tx<{ id: string; slug: string; cityId: string }[]>`
    select a.id, a.slug, a.city_id from public.areas a join public.cities c on c.id = a.city_id
     where c.slug = 'nairobi' and a.polygon is not null and a.slug = any(${[...new Set(MADE_UP_VENUES.map((v) => v.area))]}::text[])`;
  await refuseRealNames(tx);

  const out: { venue: MadeUpVenue; outcome: LoadOutcome }[] = [];
  for (const v of MADE_UP_VENUES) {
    const area = areas.find((a) => a.slug === v.area);
    if (!area) throw new MadeUpRefusal(`refusing: this database has no shape for the area "${v.area}". Nothing was changed.`);
    const [was] = await tx<{ name: string; listingStatus: string; lat: number; lng: number }[]>`
      select name, listing_status, extensions.st_y(location::extensions.geometry) as lat, extensions.st_x(location::extensions.geometry) as lng
        from public.places where id = ${v.id} for update`;
    if (was && was.name !== v.name)
      throw new MadeUpRefusal(`refusing: the place kept for "${v.name}" has another name now. Nothing was changed.`);
    if (was?.listingStatus === "removed") {
      out.push({ venue: v, outcome: "left removed (staff took it down)" });
      continue;
    }

    // Checked every time: a real place may have been imported onto the spot since the last load.
    const spot = await freeSpot(tx, v, area.id, was ?? v.near);
    if (!spot) throw new MadeUpRefusal(`refusing: no free spot near "${v.name}" in ${v.area}. Nothing was changed.`);
    const moved = was !== undefined && (Math.abs(spot.lat - was.lat) > 1e-7 || Math.abs(spot.lng - was.lng) > 1e-7);
    const at = tx`extensions.st_setsrid(extensions.st_makepoint(${spot.lng}, ${spot.lat}), 4326)::extensions.geography`;

    if (!was) {
      const hours = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["10:00-23:00"]]));
      await tx`
        insert into public.places (id, name, category, subcategory, location, city_id, area_id, locality, country, hours, status,
                                   listing_status, price_band, price_per_head_minor, currency, booking_method, group_capacity, description, last_verified)
        values (${v.id}, ${v.name}, ${v.category}, ${v.subcategory}, ${at}, ${area.cityId}, ${area.id}, 'Nairobi', 'KE', ${tx.json(hours)}, 'open',
                'live', 2, 150000, 'KES', 'whatsapp', 20, 'A made-up venue for testing. It is not a real place and no table here is real.', now())`;
    } else if (moved || was.listingStatus !== "live") {
      await tx`update public.places set location = ${at}, listing_status = 'live' where id = ${v.id}`;
    }
    const listed = await tx`
      insert into public.demo_venues (place_id, script, added_by) values (${v.id}, ${v.script}, 'script')
      on conflict (place_id) do nothing returning place_id`;
    out.push({
      venue: v,
      outcome: !was ? "added" : was.listingStatus !== "live" || listed.length ? "put back" : moved ? "moved off a real spot" : "already there",
    });
  }
  return out;
}

/**
 * Tables whose rows are about the venue itself: written by the load, or worked out by the database and
 * its ranking jobs. They go with it. A row in any other table that points at a venue is somebody's, and
 * keeps the venue.
 */
const VENUE_OWN_TABLES: ReadonlySet<string> = new Set([
  "demo_venues", "place_external_ids", "place_field_values", "place_sources", "place_stats", "place_tags", "place_kinds",
  // Worked out by jobs; the service key may not even read them.
  "ranking.place_docs", "ranking.taste_neighbours", "ranking.affinity", "ranking.item_seen", "ranking.wikipedia_article_links",
  "private.source_switched_off_places",
]);

/** Whether anything that is not the venue's own points at it. Read from the database, so a new table counts too. */
async function somethingPointsAt(tx: Tx, placeId: string): Promise<boolean> {
  const refs = await tx<{ table: string; column: string }[]>`
    select c.conrelid::regclass::text as table, quote_ident(a.attname) as column
      from pg_catalog.pg_constraint c join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.conparentid = 0 and c.confrelid = 'public.places'::regclass`;
  for (const r of refs) {
    if (VENUE_OWN_TABLES.has(r.table)) continue;
    // Both names come from the database's own catalogue, already quoted.
    const [hit] = await tx`select 1 from ${tx.unsafe(r.table)} where ${tx.unsafe(r.column)} = ${placeId} limit 1`;
    if (hit) return true;
  }
  // A report points at a venue without a foreign key, so the catalogue above does not see it.
  const [report] = await tx`select 1 from public.reports where target_table = 'places' and target_id = ${placeId} limit 1`;
  return Boolean(report);
}

export interface Removal {
  /** Rows deleted: nothing of anybody's pointed at them. */
  deleted: number;
  /** Kept, hidden from every list and off the booking list, because someone's rows point at them. */
  hidden: number;
  /** Open booking requests and desk requests at these venues that were closed. */
  requestsClosed: number;
}

/** Takes away the 12 and nothing else. Bookings stay as records; open ones are closed first. */
export async function removeMadeUpVenues(tx: Tx): Promise<Removal> {
  await tx`select pg_advisory_xact_lock(hashtext('made_up_venues'))`;
  // Only a row that still has its label is ours.
  const rows = await tx<{ id: string; listingStatus: string }[]>`
    select id, listing_status from public.places where id = any(${IDS}::uuid[]) and name ~ '\\(demo\\)$' order by id for update`;
  const ids = rows.map((r) => r.id);
  const out: Removal = { deleted: 0, hidden: 0, requestsClosed: 0 };
  if (!ids.length) return out;

  // Still running: a Tilly request the organiser could withdraw (an unanswered or failed one included, which
  // a late answer could still turn into a table), or a table they asked for themselves with no answer yet.
  const agentOpen = [...TB.WITHDRAWABLE, "held"] as string[];
  const open = await tx<{ id: string; planId: string; agent: boolean }[]>`
    select id, plan_id, agent_memory is not null as agent from public.bookings
     where place_id = any(${ids}::uuid[])
       and case when agent_memory is null then state <> all(${FINAL_STATES as unknown as string[]}::text[]) else state = any(${agentOpen}::text[]) end
     order by plan_id, id`;
  // Plan first, then the booking: the same order as the routes, so a tap at the same moment never deadlocks.
  for (const b of open) {
    await tx`select id from public.plans where id = ${b.planId} for update`;
    if (b.agent) {
      const row = await loadAgentBooking(tx, b.planId, b.id, true);
      if (!agentOpen.includes(row.agentMemory.state)) continue;
      // While the venue is still on the demo list: the agent's closing note is written, and goes nowhere.
      const r = await runAgentEvent(tx, row, { type: "withdraw", reason: "plan_moved_on" }, { cause: "agent", by: null });
      if (r.first.outcome === "moved") out.requestsClosed++;
    } else {
      const [row] = await tx<BookingRow[]>`select ${COLUMNS(tx)} from public.bookings where id = ${b.id} for update`;
      if (!row || (FINAL_STATES as readonly string[]).includes(row.state)) continue;
      await changeBooking(tx, row, { state: "withdrawn", awaitingApproval: null, approvalReasons: null }, "made_up_venue_removed");
      await tx`update public.plans set status = 'locked', state_version = state_version + 1, updated_at = now()
                where id = ${b.planId} and status = 'booking' and not exists (
                  select 1 from public.bookings o where o.plan_id = ${b.planId} and o.state <> all(${FINAL_STATES as unknown as string[]}::text[]))`;
      out.requestsClosed++;
    }
  }
  const desk = await tx`update public.booking_desk_requests set status = 'dropped', updated_at = now()
                         where place_id = any(${ids}::uuid[]) and status = 'open' returning id`;
  out.requestsClosed += desk.length;
  // No scripted answer arrives from a venue that has been taken away.
  await tx`update public.job_timers set fired_at = now(), result = 'cancelled', updated_at = now()
            where fired_at is null and kind = 'demo_venue_delivery'
              and target_id in (select id from public.bookings where place_id = any(${ids}::uuid[]))`;
  await tx`delete from public.demo_venues where place_id = any(${ids}::uuid[])`;

  for (const r of rows) {
    if (await somethingPointsAt(tx, r.id)) {
      if (r.listingStatus === "live") await tx`update public.places set listing_status = 'hidden' where id = ${r.id}`;
      out.hidden++;
    } else {
      await tx`delete from public.places where id = ${r.id}`;
      out.deleted++;
    }
  }
  return out;
}
