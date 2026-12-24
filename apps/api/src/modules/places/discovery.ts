import type { Deps } from "../../deps";
import { flaggedAdult, leaveOut18 } from "../../lib/age";
import { notFound, unauthorised } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import type { Limit } from "../../lib/limits";
import { gateWhere, viewerSwitches } from "../consents/switch";
import { adviseRanked } from "../advisory/apply";
import type { FeedName, FeedQuery } from "@tonightly/contracts";
import type { z } from "zod";
import { ENGINE_FEEDS, feedOrigin, rankFeed } from "./picks";
// B25's package, read from source (as takes reads services/trust): apps/api/package.json is not B42's.
import { createRanking, FIRST_CATEGORIES, HashingEmbedder, isNightlifeRow, tagsAskNightlife, type Queryable, type Ranking } from "../../../../../packages/ranking/src/index";

/**
 * Search and feeds: `GET /search` and `GET /feeds/:feed`, on B25's ranking SQL. The database applies
 * the caller's hard limits (allergies, diet, age, "not tonight") itself from the viewer ID we pass, so
 * the viewer is only ever the checked session's user, or null when signed out.
 *
 * Embeddings: the free local hashing embedder only (zero spend, 2 Dec). A hosted model plugs in
 * through `HttpEmbeddingProvider` later, by config, once Nilay says yes.
 */

/**
 * The ranking client speaks `pg` (`query(text, values)`, JSON sent as a string to `$n::jsonb`). The
 * API's driver (postgres.js) would encode that string as JSON a second time for a jsonb parameter,
 * so the SQL would get a JSON string, not the object: `$n::jsonb` becomes `($n::text)::jsonb`.
 */
export function pgText(text: string): string {
  return text.replace(/\$(\d+)::jsonb\b/g, "($$$1::text)::jsonb");
}

/** The ranking schema is granted to service_role only, so every ranking call runs as the service key. */
export function rankingDb(deps: Deps): Queryable {
  return {
    query: <R>(text: string, values: unknown[] = []) =>
      deps.db.service(null, async (tx) => ({ rows: (await tx.unsafe(pgText(text), values as never[])) as unknown as R[] })),
  };
}

const cache = new WeakMap<Deps, Ranking>();
/** One ranking client per API process (it caches the city's vocabulary and mix settings). */
export function rankingFor(deps: Deps): Ranking {
  let r = cache.get(deps);
  if (!r) {
    r = createRanking({ db: rankingDb(deps), embedder: new HashingEmbedder() });
    cache.set(deps, r);
  }
  return r;
}

/**
 * Comparing results with and without a Plan can hint at the group's private needs (B25 README), so
 * Plan searches have their own, tighter limit on top of the route's read class.
 */
const PLAN_LIMIT: Limit[] = [{ name: "ranking.plan.minute", windowSeconds: 60, max: 30 }];

/** A Plan context needs a signed-in, approved member who is not out (the ranking SQL's own rule). */
async function checkPlan(deps: Deps, userId: string | null, planId: string | undefined): Promise<void> {
  if (!planId) return;
  if (!userId) throw unauthorised("Sign in to search for a Plan.");
  await deps.limiter.hit(PLAN_LIMIT, `user:${userId}`);
  const [m] = await deps.db.service(userId, (tx) => tx<{ ok: number }[]>`
    select 1 as ok from public.plan_members
     where plan_id = ${planId} and user_id = ${userId} and join_approved and state <> 'out'`);
  // Same answer for "no such Plan" and "not yours", so a Plan's ID tells a stranger nothing.
  if (!m) throw notFound("No such Plan.");
}

/** The ranking SQL's own refusals, as caller errors (a race with leaving the Plan, say). */
function fromRanking(e: unknown): never {
  const code = (e as { code?: string } | null)?.code;
  if (code === "P0002" || code === "42501") throw notFound("No such Plan.");
  if (e instanceof RangeError) throw Object.assign(new Error(e.message), { code: "22023" });
  throw e;
}


type FeedQ = z.infer<typeof FeedQuery>;

/**
 * One feed page for a viewer, ranked by the SQL, then ordered by the one engine for the Today and
 * Explore feeds. Used by `GET /feeds/:feed` and by Today's rows (`GET /today`), so both read the same.
 */
export async function feedFor(deps: Deps, viewer: string | null, feed: FeedName, q: FeedQ, young: boolean) {
  await checkPlan(deps, viewer, q.planId);
  const pos = gateWhere({ lat: q.lat, lng: q.lng, pointFrom: q.pointFrom }, await viewerSwitches(deps.db, viewer));
  const f = await rankingFor(deps)
    .feed(viewer, feed, {
      city: q.city,
      lat: pos.lat,
      lng: pos.lng,
      planId: q.planId,
      at: q.at,
      page: q.page,
      pageSize: q.pageSize,
      radiusKm: q.radiusKm,
      maxTravelMin: q.maxTravelMin,
      includeWeekend: q.includeWeekend,
      collectionId: q.collectionId,
      occasion: q.occasion,
      areaId: q.areaId, // ps25
    })
    .catch(fromRanking);
  const at = q.at ? new Date(q.at) : new Date();
  // The SQL leaves 18+ places out for the signed-in person who said they are under 18; this also covers our web server's word for them.
  const items = young ? f.items.filter((i) => !flaggedAdult(i.flags)) : f.items;
  const a = await adviseRanked(deps, `feed:${feed}`, items, at, q.city); // ps30
  // Today and Explore feeds: the one engine orders the place and event cards and gives each its
  // match and reason (plan/19 3b.2). Advisories are already applied above. Other feeds keep the SQL's order.
  if (!ENGINE_FEEDS.has(feed)) return { ...f, items: a.rows, advisories: a.advisories };
  const origin = feedOrigin(pos, q.pointFrom);
  const ranked = rankFeed(feed, a.rows, { at, ...(origin ? { origin } : {}) }, {}, { includeWeekend: q.includeWeekend });
  return { ...f, items: ranked.items, advisories: a.advisories };
}

export const discoveryHandlers: Handlers = {
  search: handler("search", async ({ deps, auth, query: q, c }) => {
    const young = await leaveOut18(deps, auth?.userId, c);
    const viewer = auth?.userId ?? null;
    await checkPlan(deps, viewer, q.planId);
    // A position goes to ranking only with the location consent; it is used for this request only.
    const pos = gateWhere({ lat: q.lat, lng: q.lng, pointFrom: q.pointFrom }, await viewerSwitches(deps.db, viewer));
    // Nothing asked for (no words, no kind, and no tag but who it suits): bars and clubs are not a default suggestion.
    const open = !q.q?.trim() && !q.categories?.length && !q.subcategories?.length && !tagsAskNightlife(q.tags);
    const placesOnly = q.kinds?.length === 1 && q.kinds[0] === "place";
    const r = await rankingFor(deps)
      .search(viewer, {
        q: q.q,
        city: q.city,
        lat: pos.lat,
        lng: pos.lng,
        planId: q.planId,
        at: q.at,
        kinds: q.kinds,
        filters: {
          // Asked of the search itself where it can be, so a page is full. An event is judged by its kind below.
          categories: open && placesOnly ? [...FIRST_CATEGORIES] : q.categories,
          subcategories: q.subcategories,
          tagsAll: q.tags,
          vibes: q.vibes,
          areaIds: q.areaIds,
          radiusKm: q.radiusKm,
          maxTravelMin: q.maxTravelMin,
          openNow: q.openNow,
          goingOut: q.goingOut,
          minRating: q.minRating,
          maxPriceMinor: q.maxPriceMinor,
          maxPriceBand: q.maxPriceBand as 1 | 2 | 3 | 4 | undefined,
          diets: q.diets,
          allergenFree: q.allergenFree,
          bookable: q.bookable,
          from: q.from,
          to: q.to,
        },
        limit: q.limit,
        offset: q.offset,
      })
      .catch(fromRanking);
    // ps30: hidden areas left out, warned ones noted, at the search's time (a short page keeps hasMore).
    const found = r.results.filter((x) => !(young && flaggedAdult(x.flags)) && !(open && isNightlifeRow(x)));
    const a = await adviseRanked(deps, "search", found, q.at ? new Date(q.at) : new Date(), q.city);
    return { ...r, results: a.rows, advisories: a.advisories };
  }),

  getFeed: handler("getFeed", async ({ deps, auth, params, query: q, c }) => feedFor(deps, auth?.userId ?? null, params.feed, q, await leaveOut18(deps, auth?.userId, c))),
};
