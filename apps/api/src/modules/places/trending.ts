import type { TrendingReason as TrendingReasonSchema } from "@tonightly/contracts";
import type { z } from "zod";
import type { Deps } from "../../deps";
import { adultIds, leaveOut18 } from "../../lib/age";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, conflict, forbidden, notFound } from "../../lib/errors";
import { handler } from "../../lib/http";
import type { JobHandler } from "../../worker/handlers";
// B25's package, read from source (as discovery.ts does).
import { readTrendingFeed, runTrendingHourly } from "../../../../../packages/ranking/src/trendingJob";
import { isNightlife } from "../../../../../packages/ranking/src/index";
import { rankingDb } from "./discovery";

/**
 * Trending now (pltrend). The feed shows only items a person published from the admin queue (or the
 * confidence rule in app_config, off by default), and only while they are still on this hour's list.
 * The cards are read as the caller, so a listing that is no longer live drops out here too.
 * Bars and clubs are left out: these lists fill Today and Explore's first screen (engine/nightlife.ts).
 */

interface PlaceRow {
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
  lastVerified: Date | null;
}

interface EventRow {
  id: string;
  title: string;
  category: string;
  subcategories: string[] | null;
  startsAt: Date;
  endsAt: Date | null;
  placeId: string | null;
  venueText: string | null;
  priceFromMinor: number | null;
  currency: string | null;
  status: string;
  label: "verified" | "found" | "unconfirmed";
  lastChecked: Date | null;
}

async function placeCards(tx: Tx, ids: string[]) {
  const rows = await tx<PlaceRow[]>`
    select p.id, p.name, p.category, p.subcategory, extensions.st_y(p.location::extensions.geometry) as lat,
           extensions.st_x(p.location::extensions.geometry) as lng, p.area_id, p.price_band, p.price_per_head_minor,
           p.currency, p.status, p.is_claimed, p.last_verified
      from public.places p where p.id = any(${ids}::uuid[]) and p.listing_status = 'live'`;
  return new Map(
    rows.map((r) => [
      r.id,
      {
        id: r.id, name: r.name, category: r.category, subcategory: r.subcategory, location: { lat: r.lat, lng: r.lng },
        areaId: r.areaId, priceBand: r.priceBand, pricePerHeadMinor: r.pricePerHeadMinor, currency: r.currency,
        status: r.status, isClaimed: r.isClaimed, distanceM: null, lastVerified: iso(r.lastVerified),
      },
    ]),
  );
}

async function eventCards(tx: Tx, ids: string[]) {
  const rows = await tx<EventRow[]>`
    select e.id, e.title, e.category, e.subcategories, e.starts_at, e.ends_at, e.place_id, e.venue_text, e.price_from_minor, e.currency,
           e.status, e.label, e.last_checked
      from public.events e where e.id = any(${ids}::uuid[])`;
  return new Map(rows.map((r) => [r.id, { ...r, startsAt: isoReq(r.startsAt), endsAt: iso(r.endsAt), lastChecked: iso(r.lastChecked) }]));
}

/** The admin functions raise 42501, P0002 and 55000 with a plain message; keep it for staff. */
function staffError(e: unknown): never {
  const err = e as { code?: string; message?: string };
  if (err?.code === "42501") throw forbidden("Your staff role cannot do that.");
  if (err?.code === "P0002") throw notFound("That Trending item is not in the queue.");
  if (err?.code === "55000") throw conflict("conflict", err.message ?? "Already decided.");
  if (err?.code === "22023") throw new ApiError(400, "bad_request", err.message ?? "That value is not allowed.");
  throw e;
}

interface QueueRow {
  id: string;
  kind: "place" | "event";
  itemId: string;
  cityId: string;
  title: string | null;
  rank: number;
  score: number;
  why: "new_event" | "entered" | "rising";
  reasonText: string;
  reasons: z.infer<typeof TrendingReasonSchema>[];
  status: "waiting" | "published" | "rejected" | "ended" | "withdrawn";
  onList: boolean;
  createdAt: Date;
  decidedAt: Date | null;
  decidedHow: "staff" | "auto" | null;
  publishedAt: Date | null;
}

export async function trendingFeed(deps: Deps, viewer: string | null, cityId: string, kind: "place" | "event", limit: number, young: boolean) {
  // Read wide: what is left out below must not leave the list short.
  let rows = await readTrendingFeed(rankingDb(deps), cityId, kind, 50);
  if (young && rows.length) {
    const adult = await deps.db.service(null, (tx) => adultIds(tx, rows.map((r) => r.id)));
    rows = rows.filter((r) => !adult.has(r.id));
  }
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  if (kind === "place") {
    const cards = await deps.db.asCaller(viewer, (tx) => placeCards(tx, ids));
    return rows.flatMap((r) => {
      const place = cards.get(r.id);
      return place && !isNightlife(place) ? [{ kind: r.kind, rank: r.rank, reasons: r.reasons, isNew: r.isNew, place, event: null }] : [];
    }).slice(0, limit);
  }
  const cards = await deps.db.asCaller(viewer, (tx) => eventCards(tx, ids));
  return rows.flatMap((r) => {
    const event = cards.get(r.id);
    if (!event) return [];
    const { subcategories, ...shown } = event;
    return isNightlife({ kind: "event", category: event.category, tags: subcategories }) ? [] : [{ kind: r.kind, rank: r.rank, reasons: r.reasons, isNew: r.isNew, place: null, event: shown }];
  }).slice(0, limit);
}

/**
 * PF21: what Today may say about its trend rows. `countedAt` is the hour the published list was counted
 * (null with nothing listed: then no time is claimed). `paused` is the hourly run switched off: its old
 * lists are then not shown as trends.
 */
export async function trendState(deps: Deps, cityId: string): Promise<{ countedAt: string | null; paused: boolean }> {
  const [job] = await deps.db.service(null, (tx) => tx<{ enabled: boolean }[]>`
    select enabled from public.job_schedules where name = 'trending_hourly'`);
  if (job?.enabled === false) return { countedAt: null, paused: true };
  const { rows } = await rankingDb(deps).query<{ counted: Date | string | null }>(
    `select max(f.hour) as counted
       from (select hour from ranking.trending_feed($1::uuid, 'place', 50)
             union all
             select hour from ranking.trending_feed($1::uuid, 'event', 50)) f`,
    [cityId],
  );
  const counted = rows[0]?.counted ?? null;
  return { countedAt: counted === null ? null : new Date(counted).toISOString(), paused: false };
}

/** The hour the published list of this kind was counted, or null with nothing listed. */
async function countedHour(deps: Deps, cityId: string, kind: "place" | "event"): Promise<string | null> {
  const { rows } = await rankingDb(deps).query<{ counted: Date | string | null }>(
    "select max(hour) as counted from ranking.trending_feed($1::uuid, $2::text, 50)", [cityId, kind]);
  const counted = rows[0]?.counted ?? null;
  return counted === null ? null : new Date(counted).toISOString();
}

/** Where Plansy starts (the launch city): the city when a request names none. */
const LAUNCH_CITY = "nairobi";

/** "Run now" for ops and the founder: this hour's Trending job at once. Callers check the role. Safe to repeat. */
export const runTrendingNow = (deps: Deps) => runTrendingHourly(rankingDb(deps));

export const trendingHandlers = {
  getTrending: handler("getTrending", async ({ deps, auth, query, c: ctx }) => {
    const [c] = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<{ id: string }[]>`
      select id from public.cities
       where ${query.cityId ? tx`id = ${query.cityId}` : tx`slug = ${query.city ?? LAUNCH_CITY}`}`);
    if (!c) throw notFound("We don't know that city.");
    const items = await trendingFeed(deps, auth?.userId ?? null, c.id, query.kind, query.limit, await leaveOut18(deps, auth?.userId, ctx));
    const countedAt = items.length ? await countedHour(deps, c.id, query.kind) : null;
    return { kind: query.kind, cityId: c.id, ...(countedAt ? { countedAt } : {}), items };
  }),

  staffTrendingQueue: handler("staffTrendingQueue", async ({ deps, query }) => {
    const rows = await deps.db.service(null, (tx) => tx<QueueRow[]>`
      select id, kind, item_id, city_id, title, rank, score, why, reason_text, reasons, status, on_list, created_at,
             decided_at, decided_how, published_at
        from ranking.trending_queue(${query.status}, ${query.cityId ?? null}::uuid, ${query.limit})`);
    return {
      entries: rows.map((r) => ({
        ...r, score: Number(r.score), createdAt: isoReq(r.createdAt), decidedAt: iso(r.decidedAt), publishedAt: iso(r.publishedAt),
      })),
    };
  }),

  staffTrendingDecide: handler("staffTrendingDecide", async ({ deps, user, params, body }) => {
    try {
      const [row] = await deps.db.service(user.userId, (tx) => tx<{ r: { id: string; status: QueueRow["status"] } }[]>`
        select private.admin_trending_decide(${user.userId}::uuid, ${params.entryId}::uuid, ${body.decision}, ${body.reason ?? null}) as r`);
      return row!.r;
    } catch (e) {
      staffError(e);
    }
  }),

  staffTrendingRefresh: handler("staffTrendingRefresh", async ({ deps }) => runTrendingNow(deps)),
};

/** The job kind of the hourly run. The public.job_schedules row `trending_hourly` names the same kind. */
export const TRENDING_JOB = "ranking.trending_hourly";

/**
 * The hourly Trending job, for the worker (apps/api/src/worker/handlers.ts). It scores the hour that
 * has just started, stores the lists and puts new and rising items in the admin queue. Safe to repeat:
 * the database pins the run to the hour. `payload.at` (an ISO time) scores another hour, for a catch-up.
 */
export const trendingJobHandlers: Record<string, JobHandler> = {
  [TRENDING_JOB]: async (deps, job) => {
    const at = typeof job.payload.at === "string" && !Number.isNaN(Date.parse(job.payload.at)) ? new Date(job.payload.at) : new Date();
    return { ...(await runTrendingHourly(rankingDb(deps), at)) };
  },
};
