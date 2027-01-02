import type { Context, Hono } from "hono";
import { z } from "zod";
import {
  addDays,
  isLinkoutSubject,
  isLinkoutTarget,
  linkoutDay,
  linkoutTotals,
  type LinkoutStore,
  type LinkoutSubject,
} from "../../../../../packages/analytics/src/linkouts";
import type { Deps } from "../../deps";
import { bad, forbidden, notFound, unauthorised } from "../../lib/errors";
import { safeEqual } from "../../lib/crypto";
import { callerIp, staffRolesOf } from "../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";
import { PgLinkoutStore } from "./pg-store";
import { MAP_PROVIDERS, resolveLinkout, RIDE_PROVIDERS, type LinkoutRecord, type MapProvider, type RideProvider } from "./targets";
import { identify } from "./visitor";

export { resolveLinkout, safeStoredUrl, MAP_PROVIDERS, RIDE_PROVIDERS, type LinkoutRecord } from "./targets";
export { mintVisitorToken } from "./visitor";
export { PgLinkoutStore } from "./pg-store";
export { linkoutRoutes } from "./contract";

/**
 * Link-out tracking (plan/13 row LO).
 *
 *   GET /out/:kind/:id/:target[?map=google|apple|osm&ride=uber&v=<visitor token>]
 *       kind: place | event; target: ticket | venue_site | directions | ride.
 *       Counts the tap, then answers 302 to the link held on the record. 404 if the listing is not
 *       live or has no such link; 400 if a `to` is sent at all (the destination is never the caller's: no open redirect).
 *   GET /places/:placeId/linkouts?days=30   and   GET /events/:eventId/linkouts?days=30
 *       Daily counts for the place or event page: { subject, from, to, days: [{day, target, clicks}], totals }.
 *
 * What is stored (database tables in linkouts.sql; the migration
 * supabase/migrations/20261206121100_lo_01_linkout_counts.sql holds the same SQL, and a test keeps the
 * two equal): place or event, target type, day, a count. To count a person once per target
 * per day the store also keeps, for up to three local days, an HMAC (salted with API_HASH_KEY) of the day and
 * a visitor id, and of the day and the network. The visitor id is the account (Bearer, signed in), else a
 * signed `v` token the API minted for the app, else an id worked out on the server from the network and
 * user agent (see visitor.ts). /out sets no cookie and ignores any cookie it is sent. The raw IP, user
 * agent, id and device id are never stored. The network HMAC and the cap apply to signed-out taps only
 * (Bearer and `v` visitors carry no network key): the IP never counts as a person, and one network may
 * have at most 20 distinct signed-out visitors per listing, target and day; its taps beyond that count
 * once between them. A bad or expired token never blocks the link. HEAD requests, prefetch and known
 * link-preview and crawler agents are redirected but not counted. Old rows are removed when a later tap
 * arrives; a daily clean-up is not set up yet.
 *
 * Mounted: buildApp in app.ts calls `mountLinkouts(app, deps)` before mountRoutes, and the route
 * table is `linkoutRoutes` in contract.ts (`extraRouteTables.linkouts`). Mounting touches no database.
 */

export interface LinkoutRecords {
  find(subject: LinkoutSubject): Promise<LinkoutRecord | null>;
}

export interface LinkoutOptions {
  store?: LinkoutStore;
  records?: LinkoutRecords;
  now?: () => Date;
  /** Who may read the counts. Default: signed-in staff (`requireStaff`). */
  canRead?: (c: Context) => Promise<void>;
}

const DEFAULT_ZONE = "Africa/Nairobi";
const Uuid = z.uuid();
const DaysQuery = z.coerce.number().int().min(1).max(90).default(30);

/**
 * Reads live places and events as a signed-out visitor, so hidden listings are never linked to. A web address
 * nobody opened and found to be the place's own is no address: there is no link-out to it, and none to an event's
 * ticket link on that same site.
 */
export function dbLinkoutRecords(deps: Deps): LinkoutRecords {
  return {
    async find(subject) {
      if (subject.kind === "place") {
        // The day boundary is the place's own city's (cities.time_zone); Nairobi only if it has none.
        const [p] = await deps.db.asAnon((tx) => tx<{ website: string | null; lat: number | null; lng: number | null; timeZone: string | null }[]>`
          select private.place_website_shown(p.id) as website, extensions.st_y(p.location::extensions.geometry) as lat, extensions.st_x(p.location::extensions.geometry) as lng,
                 c.time_zone
            from public.places p left join public.cities c on c.id = p.city_id
           where p.id = ${subject.id}`);
        if (!p) return null;
        return { subject, website: p.website, ticketUrl: null, location: loc(p.lat, p.lng), timeZone: p.timeZone ?? DEFAULT_ZONE };
      }
      const [e] = await deps.db.asAnon((tx) => tx<{ ticketUrl: string | null; timeZone: string | null; website: string | null; lat: number | null; lng: number | null }[]>`
        select private.event_ticket_shown(e.id) as ticket_url, e.time_zone, private.place_website_shown(p.id) as website,
               extensions.st_y(coalesce(p.location, e.venue_location)::extensions.geometry) as lat,
               extensions.st_x(coalesce(p.location, e.venue_location)::extensions.geometry) as lng
          from public.events e left join public.places p on p.id = e.place_id
         where e.id = ${subject.id}`);
      if (!e) return null;
      return { subject, website: e.website, ticketUrl: e.ticketUrl, location: loc(e.lat, e.lng), timeZone: e.timeZone ?? DEFAULT_ZONE };
    },
  };
}

/** Link previews in chat apps, search and social crawlers, and other bots. */
const NOT_A_PERSON =
  /bot|crawl|spider|slurp|preview|linkedinbot|pinterestbot|twitterbot|telegrambot|slackbot|discordbot|skypeuripreview|facebookexternalhit|whatsapp\/|embedly|curl|wget|python-requests|headless/i;

/** HEAD and prefetch are not a person's tap; nor are known preview and crawler agents. */
export function countsAsPerson(c: Context): boolean {
  if (c.req.method === "HEAD") return false;
  const purpose = `${c.req.header("sec-purpose") ?? ""} ${c.req.header("purpose") ?? ""} ${c.req.header("x-moz") ?? ""}`;
  if (/prefetch|prerender/i.test(purpose)) return false;
  return !NOT_A_PERSON.test(c.req.header("user-agent") ?? "");
}

const loc = (lat: number | null, lng: number | null) => (lat === null || lng === null ? null : { lat, lng });

function validZone(tz: string): string {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_ZONE;
  }
}

/** Staff only: a live session of a signed-in person who holds a staff role (and the staff gateway, if one is set). */
export async function requireStaff(deps: Deps, c: Context): Promise<void> {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  if (!m) throw unauthorised("Sign in with a staff account to read link-out numbers.");
  const claims = await verifyAccessToken(deps.config, m[1]!);
  if (!claims) throw unauthorised("Sign in with a staff account to read link-out numbers.");
  const secret = deps.config.staffGatewaySecret;
  if (secret && !safeEqual(c.req.header("x-staff-gateway") ?? "", secret)) throw forbidden("Staff tools open only through the staff gateway.");
  const [live] = await deps.db.service(null, (tx) => tx<{ ok: boolean }[]>`
    select true as ok from public.api_sessions s join public.users u on u.id = s.user_id
     where s.id = ${claims.sid} and s.user_id = ${claims.sub} and s.revoked_at is null and s.expires_at > now()
       and u.deleted_at is null and u.status <> 'suspended'`);
  if (!live) throw unauthorised("You were signed out. Sign in again.");
  if ((await staffRolesOf(deps, claims.sub)).length === 0) throw forbidden("Only staff can read link-out numbers.");
}

/** Mounts the link-out routes and returns the store (for the integrator and tests). */
export function mountLinkouts(app: Hono, deps: Deps, opts: LinkoutOptions = {}): LinkoutStore {
  const store = opts.store ?? new PgLinkoutStore(deps.db);
  const records = opts.records ?? dbLinkoutRecords(deps);
  const now = opts.now ?? (() => new Date());
  const canRead = opts.canRead ?? ((c: Context) => requireStaff(deps, c));

  const limit = (c: Context) => deps.limiter.hit(CLASS_LIMITS.read, `ip:${ipKey(callerIp(c, deps.config.trustProxy))}`);

  app.get("/out/:kind/:id/:target", async (c) => {
    const { kind, id, target } = c.req.param();
    if (!isLinkoutSubject(kind) || !isLinkoutTarget(target) || !Uuid.safeParse(id).success) throw notFound("No such link.");
    if (c.req.query("to") !== undefined) throw bad("This link takes no destination.");
    const mapQ = c.req.query("map");
    const rideQ = c.req.query("ride");
    if (mapQ !== undefined && !Object.hasOwn(MAP_PROVIDERS, mapQ)) throw bad("Pick a map: google, apple or osm.");
    if (rideQ !== undefined && !Object.hasOwn(RIDE_PROVIDERS, rideQ)) throw bad("Pick a ride app: uber.");
    await limit(c);

    const rec = await records.find({ kind, id });
    if (!rec) throw notFound(kind === "place" ? "That place isn't listed." : "That event isn't listed.");
    const r = resolveLinkout(rec, target, { map: mapQ as MapProvider | undefined, ride: rideQ as RideProvider | undefined });
    if (!r.ok) {
      throw notFound("This listing has no such link.");
    }

    // Told not to index; previews, crawlers and prefetch are sent on but never counted as a person.
    c.header("x-robots-tag", "noindex, nofollow");
    if (!countsAsPerson(c)) return c.redirect(r.url, 302);

    const at = now();
    const day = linkoutDay(at, validZone(rec.timeZone));
    try {
      const v = await identify(deps, c, day, at.getTime());
      await store.record({ subject: rec.subject, target, day, visitorKey: v.key, networkKey: v.networkKey });
    } catch (e) {
      // Counting must never stop someone getting to their tickets.
      deps.log.error("link-out count failed", { kind, target, error: e instanceof Error ? e.message : "unknown" });
    }
    return c.redirect(r.url, 302);
  });

  const read = (kind: LinkoutSubject["kind"], param: string) => async (c: Context) => {
    const id = c.req.param(param);
    await canRead(c);
    if (!id || !Uuid.safeParse(id).success) throw notFound(kind === "place" ? "That place isn't listed." : "That event isn't listed.");
    const daysR = DaysQuery.safeParse(c.req.query("days") ?? undefined);
    if (!daysR.success) throw bad("Ask for between 1 and 90 days.");
    await limit(c);
    const rec = await records.find({ kind, id });
    if (!rec) throw notFound(kind === "place" ? "That place isn't listed." : "That event isn't listed.");
    const toDay = linkoutDay(now(), validZone(rec.timeZone));
    const fromDay = addDays(toDay, -(daysR.data - 1));
    const days = await store.daily(rec.subject, fromDay, toDay);
    return c.json({ subject: rec.subject, from: fromDay, to: toDay, days, totals: linkoutTotals(days) });
  };
  app.get("/places/:placeId/linkouts", read("place", "placeId"));
  app.get("/events/:eventId/linkouts", read("event", "eventId"));

  return store;
}
