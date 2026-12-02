import type { Context, Hono } from "hono";
import { z } from "zod";
import {
  addDays,
  isLinkoutSubject,
  isLinkoutTarget,
  linkoutDay,
  linkoutTotals,
  MemoryLinkoutStore,
  type LinkoutStore,
  type LinkoutSubject,
} from "../../../../../packages/analytics/src/linkouts";
import type { Deps } from "../../deps";
import { hmac } from "../../lib/crypto";
import { bad, notFound } from "../../lib/errors";
import { callerIp } from "../../lib/http";
import { CLASS_LIMITS, ipKey } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";
import { MAP_PROVIDERS, resolveLinkout, type LinkoutRecord, type MapProvider } from "./targets";

export { resolveLinkout, safeStoredUrl, MAP_PROVIDERS, type LinkoutRecord } from "./targets";

/**
 * Link-out tracking (plan/13 row LO).
 *
 *   GET /out/:kind/:id/:target[?to=<link on the same site>&map=google|apple|osm]
 *       kind: place | event; target: ticket | venue_site | directions.
 *       Counts the tap, then answers 302 to the link held on the record. 404 if the listing is not
 *       live or has no such link; 400 if `to` is not on the record's site (no open redirect).
 *   GET /places/:placeId/linkouts?days=30   and   GET /events/:eventId/linkouts?days=30
 *       Daily counts for the place or event page: { subject, from, to, days: [{day, target, clicks}], totals }.
 *
 * What is stored: place or event, target type, day, a count. To count a person once per target per
 * day the store also keeps, for two days only, a key that is an HMAC (salted with API_HASH_KEY) of
 * the day and the account (signed in), else the device id header, else the IP prefix. The raw id,
 * device id and IP are never stored. A bad or expired token never blocks the link: the tap is
 * counted as signed out.
 *
 * The integrator adds one line inside buildApp in app.ts, before mountRoutes:
 *   mountLinkouts(app, deps);
 */

export interface LinkoutRecords {
  find(subject: LinkoutSubject): Promise<LinkoutRecord | null>;
}

export interface LinkoutOptions {
  store?: LinkoutStore;
  records?: LinkoutRecords;
  now?: () => Date;
}

const DEFAULT_ZONE = "Africa/Nairobi";
const Uuid = z.uuid();
const DaysQuery = z.coerce.number().int().min(1).max(90).default(30);

/** Reads live places and events as a signed-out visitor, so hidden listings are never linked to. */
export function dbLinkoutRecords(deps: Deps): LinkoutRecords {
  return {
    async find(subject) {
      if (subject.kind === "place") {
        const [p] = await deps.db.asAnon((tx) => tx<{ website: string | null; lat: number | null; lng: number | null }[]>`
          select p.website, extensions.st_y(p.location::extensions.geometry) as lat, extensions.st_x(p.location::extensions.geometry) as lng
            from public.places p where p.id = ${subject.id}`);
        if (!p) return null;
        return { subject, website: p.website, ticketUrl: null, location: loc(p.lat, p.lng), timeZone: DEFAULT_ZONE };
      }
      const [e] = await deps.db.asAnon((tx) => tx<{ ticketUrl: string | null; timeZone: string | null; website: string | null; lat: number | null; lng: number | null }[]>`
        select e.ticket_url, e.time_zone, p.website,
               extensions.st_y(p.location::extensions.geometry) as lat, extensions.st_x(p.location::extensions.geometry) as lng
          from public.events e left join public.places p on p.id = e.place_id
         where e.id = ${subject.id}`);
      if (!e) return null;
      return { subject, website: e.website, ticketUrl: e.ticketUrl, location: loc(e.lat, e.lng), timeZone: e.timeZone ?? DEFAULT_ZONE };
    },
  };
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

/** The de-duplication key: salted, and changes every day, so it can't follow a person across days. */
export async function visitorKey(deps: Deps, c: Context, day: string): Promise<string> {
  let who: string | null = null;
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  if (m) {
    const claims = await verifyAccessToken(deps.config, m[1]!);
    if (claims) who = `u:${claims.sub}`;
  }
  if (!who) {
    const device = c.req.header("x-device-id")?.slice(0, 128);
    who = device ? `d:${device}` : `ip:${ipKey(callerIp(c, deps.config.trustProxy))}`;
  }
  return hmac(deps.config.hashKey, `linkout|${day}|${who}`);
}

/** Mounts the link-out routes and returns the store (for the integrator and tests). */
export function mountLinkouts(app: Hono, deps: Deps, opts: LinkoutOptions = {}): LinkoutStore {
  const store = opts.store ?? new MemoryLinkoutStore();
  const records = opts.records ?? dbLinkoutRecords(deps);
  const now = opts.now ?? (() => new Date());

  const limit = (c: Context) => deps.limiter.hit(CLASS_LIMITS.read, `ip:${ipKey(callerIp(c, deps.config.trustProxy))}`);

  app.get("/out/:kind/:id/:target", async (c) => {
    const { kind, id, target } = c.req.param();
    if (!isLinkoutSubject(kind) || !isLinkoutTarget(target) || !Uuid.safeParse(id).success) throw notFound("No such link.");
    const to = c.req.query("to");
    const mapQ = c.req.query("map");
    if (mapQ !== undefined && !(mapQ in MAP_PROVIDERS)) throw bad("Pick a map: google, apple or osm.");
    await limit(c);

    const rec = await records.find({ kind, id });
    if (!rec) throw notFound(kind === "place" ? "That place isn't listed." : "That event isn't listed.");
    const r = resolveLinkout(rec, target, { to, map: mapQ as MapProvider | undefined });
    if (!r.ok) {
      if (r.reason === "off_record") throw bad("That link isn't on this listing.");
      throw notFound("This listing has no such link.");
    }

    const day = linkoutDay(now(), validZone(rec.timeZone));
    try {
      await store.record({ subject: rec.subject, target, day, visitorKey: await visitorKey(deps, c, day) });
    } catch (e) {
      // Counting must never stop someone getting to their tickets.
      deps.log.error("link-out count failed", { kind, target, error: e instanceof Error ? e.message : "unknown" });
    }
    return c.redirect(r.url, 302);
  });

  const read = (kind: LinkoutSubject["kind"], param: string) => async (c: Context) => {
    const id = c.req.param(param);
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
