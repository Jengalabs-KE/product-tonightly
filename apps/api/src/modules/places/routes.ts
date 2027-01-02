import { VIBE_TAGS } from "@tonightly/contracts";
import { adultIds, isAdult, leaveOut18 } from "../../lib/age";
import { iso, isoReq, type Tx } from "../../lib/db";
import { notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { eventFlags } from "../buzz/map";
import { gateWhere, viewerSwitches } from "../consents/switch";
import { buzzForDetail } from "../buzz/read";
import { adviseEvents } from "../advisory/apply";
import { eventWindow } from "../freshness/rules";
import { eventSources } from "./event-source";
import { placePhotoHandlers, placePhotos } from "./photos";
import { NON_PUBLIC_SOURCE } from "./public-sources";
import { trendingHandlers } from "./trending";
import { NIGHTLIFE_CATEGORIES, NIGHTLIFE_KINDS } from "../../../../../packages/ranking/src/index";

/**
 * Places and events are read as the caller (signed out: anon), so only live listings come back
 * and the database's column rights apply. Ranking and full search are B25's (packages/ranking);
 * this is the plain read the apps need now.
 */
interface CardRow {
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  lat: number;
  lng: number;
  areaId: string | null;
  priceBand: number | null;
  pricePerHeadMinor: number | null;
  currency: string | null;
  status: string;
  isClaimed: boolean;
  distanceM: number | null;
  lastVerified: Date | null;
}
const card = (r: CardRow) => ({
  id: r.id,
  name: r.name,
  category: r.category,
  subcategory: r.subcategory,
  location: { lat: r.lat, lng: r.lng },
  areaId: r.areaId,
  priceBand: r.priceBand,
  pricePerHeadMinor: r.pricePerHeadMinor,
  currency: r.currency,
  status: r.status,
  isClaimed: r.isClaimed,
  distanceM: r.distanceM === null ? null : Math.round(r.distanceM),
  lastVerified: iso(r.lastVerified),
});

function point(tx: Tx, p: { lat: number; lng: number }) {
  return tx`extensions.st_setsrid(extensions.st_makepoint(${p.lng}, ${p.lat}), 4326)::extensions.geography`;
}

const EVENT_CARD = (tx: Tx) => tx`
  e.id, e.title, e.category, e.starts_at, e.ends_at, e.place_id, e.venue_text, e.price_from_minor, e.currency, e.status,
  e.label, e.last_checked, e.organiser_name`;

interface EventRow {
  id: string;
  title: string;
  category: string;
  startsAt: Date;
  endsAt: Date | null;
  placeId: string | null;
  venueText: string | null;
  priceFromMinor: number | null;
  currency: string | null;
  status: string;
  label: "verified" | "found" | "unconfirmed";
  lastChecked: Date | null;
  organiserName: string | null;
}
const eventCard = (r: EventRow) => ({ ...r, startsAt: isoReq(r.startsAt), endsAt: iso(r.endsAt), lastChecked: iso(r.lastChecked) });

export const placeHandlers: Handlers = {
  // Trending now (pltrend): the feed and the staff queue.
  ...trendingHandlers,
  // ps204: venue staff add and remove their place's photos.
  ...placePhotoHandlers,

  searchPlaces: handler("searchPlaces", async ({ deps, auth, query, c }) => {
    const young = await leaveOut18(deps, auth?.userId, c);
    // The phone's own place needs the location consent, by the same rule as the feeds. Only when the caller says it is
    // that: an older build says nothing about its point and goes on as before.
    const own = query.near && query.pointFrom === "device" ? gateWhere({ ...query.near, pointFrom: query.pointFrom }, await viewerSwitches(deps.db, auth?.userId ?? null)) : null;
    const at = own && own.lat === undefined ? undefined : query.near;
    const rows = await deps.db.asCaller(auth?.userId ?? null, (tx) => {
      const near = at ? point(tx, at) : null;
      return tx<CardRow[]>`
        select p.id, p.name, p.category, p.subcategory, extensions.st_y(p.location::extensions.geometry) as lat,
               extensions.st_x(p.location::extensions.geometry) as lng, p.area_id, p.price_band, p.price_per_head_minor,
               p.currency, p.status, p.is_claimed,
               ${near ? tx`extensions.st_distance(p.location, ${near})` : tx`null::float8`} as distance_m, p.last_verified
          from public.places p
         where p.listing_status = 'live' -- a place the source switch hid is not searchable, even for a plan that keeps it
           ${young ? tx`and coalesce(p.age_limit, 0) < 18` : tx``}
           ${
             // Going-out places unless Everyday is asked for; "all" is a venue owner finding their own. A place the
             // reader's rule hid (flats, a school) is in neither list, but its owner finds it.
             query.scope === "all"
               ? query.category ? tx`and p.category = ${query.category}` : tx``
               : query.category === "other"
                 ? tx`and not private.is_going_out(p.category, p.subcategory) and not private.place_rule_hidden(p.id)`
                 : tx`and private.is_going_out(p.category, p.subcategory) ${
                     // Nothing asked for: bars and clubs are not a default suggestion (packages/ranking engine/nightlife.ts).
                     query.category ? tx`and p.category = ${query.category}` : query.q ? tx`` : tx`and p.category <> all(${[...NIGHTLIFE_CATEGORIES]}::text[])
                       and regexp_replace(lower(coalesce(p.subcategory, '')), '[^a-z0-9]+', '-', 'g') <> all(${[...NIGHTLIFE_KINDS]}::text[])`}`
           }
           ${query.cityId ? tx`and p.city_id = ${query.cityId}` : tx``}
           ${query.areaId ? tx`and p.area_id = ${query.areaId}` : tx``}
           ${query.q ? tx`and (p.name ilike ${"%" + query.q.replace(/[%_\\]/g, "\\$&") + "%"} or p.name operator(extensions.%) ${query.q})` : tx``}
           ${near ? tx`and extensions.st_dwithin(p.location, ${near}, ${query.radiusM})` : tx``}
         order by ${query.q ? tx`extensions.similarity(p.name, ${query.q}) desc,` : tx``}
                  ${near ? tx`extensions.st_distance(p.location, ${near}),` : tx``} p.name, p.id
         limit ${query.limit}`;
    });
    return { places: rows.map(card) };
  }),

  getPlace: handler("getPlace", async ({ deps, auth, params, c }) => {
    const [p] = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<(CardRow & {
      address: string | null; cityId: string | null; phone: string | null; whatsapp: string | null; website: string | null;
      instagram: string | null; hours: Record<string, unknown> | null; bookingMethod: string | null; groupCapacity: number | null;
      ageLimit: number | null; description: string | null; opensOn: string | null; lastSeen: Date | null;
    })[]>`
      select p.id, p.name, p.category, p.subcategory, extensions.st_y(p.location::extensions.geometry) as lat,
             extensions.st_x(p.location::extensions.geometry) as lng, p.area_id, p.price_band, p.price_per_head_minor,
             p.currency, p.status, p.is_claimed, null::float8 as distance_m, p.address, p.city_id, p.phone, p.whatsapp,
             private.place_website_shown(p.id) as website, p.instagram, p.hours, p.booking_method, p.group_capacity, p.age_limit, p.description,
             to_char(p.opens_on, 'YYYY-MM-DD') as opens_on, p.last_verified, p.last_seen
        from public.places p where p.id = ${params.placeId}`);
    if (!p) throw notFound("That place isn't listed.");
    if (isAdult(p.ageLimit) && (await leaveOut18(deps, auth?.userId, c))) throw notFound("That place is 18+, and you told us you're under 18.");
    // Licence credits are facts about sources, not people (place_sources is service-only). A merged
    // place also credits the sources of the records merged into it (ps202), except a removed or held
    // record and a paused or opted-out source; a split takes them off again.
    const credits = await deps.db.service(null, (tx) => tx<{ source: string; licence: string; attribution: string | null }[]>`
      select distinct ps.source, ps.licence, ps.attribution
        from public.place_sources ps
       where ps.place_id = any(private.place_credit_ids(${params.placeId}::uuid)) and ps.source <> ${NON_PUBLIC_SOURCE}
         and (ps.place_id = ${params.placeId}::uuid
              or not exists (select 1 from public.sources s where s.key = ps.source and (s.paused or s.opted_out)))
       order by ps.source`);
    const { address, cityId, phone, whatsapp, website, instagram, hours, bookingMethod, groupCapacity, ageLimit, description, opensOn, lastSeen } = p;
    const buzz = await buzzForDetail(deps, "place", p.id, []); // pui41: the same for everyone
    // pt26: the vibe tags this place's live Takes carry (b30's trigger keeps origin 'takes' rows in step
    // with live Takes). Tags only: never who wrote them.
    const vibeRows = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<{ slug: string }[]>`
      select t.slug from public.place_tags pt join public.tags t on t.id = pt.tag_id
       where pt.place_id = ${params.placeId} and pt.origin = 'takes' and pt.weight > 0 and t.status = 'shared'
         and t.slug = any (${VIBE_TAGS.map((v) => v.slug)}::text[])
       order by pt.count desc, t.slug`);
    // ps204: free photos (venue, venue website, Takes), credited. Never fails the page.
    const photos = await placePhotos(deps, { id: p.id, name: p.name, website });
    return {
      place: {
        ...card(p),
        buzz,
        vibes: vibeRows.map((r) => r.slug),
        address, cityId, phone, whatsapp, website, instagram, bookingMethod, groupCapacity, ageLimit, description, opensOn,
        // Loader data that is not an object is shown as unknown hours, never as an error.
        hours: hours && typeof hours === "object" && !Array.isArray(hours) ? hours : null,
        lastSeen: iso(lastSeen),
        credits,
        photos,
      },
    };
  }),

  listEvents: handler("listEvents", async ({ deps, auth, query, c }) => {
    const young = await leaveOut18(deps, auth?.userId, c);
    // ps25: no `from` = events that start from now on; an explicit range is the caller's.
    const w = eventWindow(query, new Date(), 14);
    const rows = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<EventRow[]>`
      select ${EVENT_CARD(tx)} from public.events e
       where e.starts_at >= ${w.from}
         and e.starts_at < ${w.to}
         ${query.cityId ? tx`and e.city_id = ${query.cityId}` : tx``}
         ${query.placeId ? tx`and e.place_id = ${query.placeId}` : tx``}
         ${query.areaId ? tx`and exists (select 1 from public.places ap where ap.id = e.place_id and ap.area_id = ${query.areaId})` : tx``}
         ${young ? tx`and coalesce(greatest(e.age_limit, (select v.age_limit from public.places v where v.id = e.place_id)), 0) < 18` : tx``}
       order by e.starts_at, e.id limit ${query.limit}`);
    // The caller cannot read a hidden venue, so its limit is looked up apart from the list.
    const adult = young ? await deps.db.service(null, (tx) => adultIds(tx, rows.map((r) => r.id))) : new Set<string>();
    // ps30: each event on its own day; a hidden area's events are left out, a warned one's carry the note.
    const a = await adviseEvents(deps, "events", rows.filter((r) => !adult.has(r.id)).map(eventCard), { from: new Date(w.from), to: new Date(w.to) }, query.cityId);
    return { events: a.events, advisories: a.advisories };
  }),

  getEvent: handler("getEvent", async ({ deps, auth, params, c }) => {
    const [e] = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<(EventRow & {
      description: string | null; ticketUrl: string | null; performers: string[];
      ageLimit: number | null; dressCode: string | null; cityId: string | null; timeZone: string;
    })[]>`
      select ${EVENT_CARD(tx)}, e.description, private.event_ticket_shown(e.id) as ticket_url, e.performers,
             e.age_limit, e.dress_code, e.city_id, e.time_zone
        from public.events e where e.id = ${params.eventId}`);
    if (!e) throw notFound("That event isn't listed.");
    // The stricter of the event's own limit and its venue's (decision 7). Read apart: the caller cannot read a hidden venue.
    const [limit] = await deps.db.service(null, (tx) => tx<{ ageLimit: number | null }[]>`
      select greatest(e.age_limit, p.age_limit) as age_limit
        from public.events e left join public.places p on p.id = e.place_id where e.id = ${e.id}`);
    e.ageLimit = limit?.ageLimit ?? e.ageLimit;
    if (isAdult(e.ageLimit) && (await leaveOut18(deps, auth?.userId, c))) throw notFound("That event is 18+, and you told us you're under 18.");
    const buzz = await buzzForDetail(deps, "event", e.id, eventFlags(e, new Date())); // pui41: the same for everyone
    const source = (await eventSources(deps, [e.id])).get(e.id);
    return { event: { ...eventCard(e), buzz, source } as never };
  }),
};
