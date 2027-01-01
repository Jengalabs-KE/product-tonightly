import { NIGHTLIFE_CATEGORIES, NIGHTLIFE_KINDS } from "../../../../../packages/ranking/src/index";
import type { Activity, ActivityListQuery } from "@tonightly/contracts";
import type postgres from "postgres";
import type { z } from "zod";
import { isAdult, leaveOut18 } from "../../lib/age";
import { iso, type Tx } from "../../lib/db";
import { notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { adviseByArea } from "../advisory/apply";

/**
 * Things to do. Read with the service connection because "listed" is the database's own rule
 * (private.activity_is_listed: live, a source that has not opted out or been paused, and a listed
 * venue), which only that connection may call. Anything not listed answers as if it did not exist.
 */
interface CardRow {
  id: string;
  title: string;
  kind: string;
  kindName: string | null;
  areaName: string | null;
  placeName: string | null;
  priceMinMinor: number | null;
  priceMaxMinor: number | null;
  currency: string | null;
  checkedAt: Date | null;
  lat: number | null;
  lng: number | null;
}

interface DetailRow extends CardRow {
  placeId: string | null;
  dayParts: Activity["dayParts"];
  durationMinMinutes: number | null;
  durationMaxMinutes: number | null;
  bestAt: Activity["bestAt"];
  bookingMethod: Activity["bookingMethod"];
  bookingUrl: string | null;
  setting: Activity["setting"];
  groupMin: number | null;
  groupMax: number | null;
  ageLimit: number | null;
  goodWithKids: boolean | null;
}

const money = (v: number | string | null) => (v === null ? null : Number(v));

const card = (r: CardRow) => ({
  id: r.id,
  title: r.title,
  kind: r.kind,
  kindName: r.kindName ?? r.kind,
  areaName: r.areaName,
  placeName: r.placeName,
  priceMinMinor: money(r.priceMinMinor),
  priceMaxMinor: money(r.priceMaxMinor),
  currency: r.currency,
  checkedAt: iso(r.checkedAt),
  location: r.lat === null || r.lng === null ? null : { lat: r.lat, lng: r.lng },
});

const CARD = (tx: Tx) => tx`
  a.id, a.title, a.kind, k.name as kind_name, ar.name as area_name, pl.name as place_name,
  a.price_min_minor, a.price_max_minor, a.currency, a.last_checked as checked_at,
  extensions.st_y(a.point::extensions.geometry) as lat, extensions.st_x(a.point::extensions.geometry) as lng`;

const JOINS = (tx: Tx) => tx`
  left join public.categories k on k.slug = a.kind
  left join public.areas ar on ar.id = a.area_id
  left join public.places pl on pl.id = a.place_id and pl.listing_status = 'live'`;

/** The stricter of the thing's own age limit and its place's. */
const AGE = (tx: Tx) => tx`greatest(a.age_limit, pl.age_limit)`;

/** Each filter that is on narrows. A fact we do not hold never passes a filter on that fact. */
function filters(tx: Tx, f: z.output<typeof ActivityListQuery>, young: boolean) {
  const on = [
    f.q && tx`to_tsvector('english', concat_ws(' ', a.title, k.name, ar.name, pl.name)) @@ websearch_to_tsquery('english', ${f.q})`,
    f.categories && tx`a.kind = any(${f.categories}::text[])`,
    f.lat !== undefined && f.lng !== undefined && f.radiusKm !== undefined &&
      tx`extensions.st_dwithin(a.point, extensions.st_setsrid(extensions.st_makepoint(${f.lng}, ${f.lat}), 4326)::extensions.geography, ${f.radiusKm * 1000})`,
    // Free is both prices stated as 0; "not stated" is never free and never under a price.
    f.free && tx`a.price_min_minor = 0 and a.price_max_minor = 0`,
    f.maxPriceMinor !== undefined && tx`coalesce(a.price_min_minor, a.price_max_minor) <= ${f.maxPriceMinor}`,
    f.groupSize !== undefined && tx`coalesce(a.group_min, 1) <= ${f.groupSize} and coalesce(a.group_max, ${f.groupSize}) >= ${f.groupSize}`,
    f.kids && tx`a.good_with_kids`,
    f.minAge !== undefined && tx`coalesce(${AGE(tx)}, 0) <= ${f.minAge}`,
    young && tx`coalesce(${AGE(tx)}, 0) < 18`,
    // Nothing asked for: a thing to do at a bar or a club is not a default suggestion (packages/ranking engine/nightlife.ts).
    !f.q && !f.categories && tx`pl.id is null or (pl.category <> all(${[...NIGHTLIFE_CATEGORIES]}::text[])
      and regexp_replace(lower(coalesce(pl.subcategory, '')), '[^a-z0-9]+', '-', 'g') <> all(${[...NIGHTLIFE_KINDS]}::text[]))`,
    f.setting && tx`a.setting in (${f.setting}, 'both')`,
    f.bookable && tx`a.booking_method in ('link', 'call', 'partner')`,
  ];
  return (on.filter(Boolean) as postgres.Fragment[]).reduce<postgres.Fragment>((all, part) => tx`${all} and (${part})`, tx``);
}

export const activityHandlers: Handlers = {
  // The list, and the search over it (words and filters). The same listed rule whatever is asked.
  listActivities: handler("listActivities", async ({ deps, auth, query, c }) => {
    const young = await leaveOut18(deps, auth?.userId, c);
    const rows = await deps.db.service(null, (tx) => tx<(CardRow & { areaId: string | null })[]>`
      select ${CARD(tx)}, a.area_id
      from public.activities a
      join public.cities c on c.id = a.city_id
      ${JOINS(tx)}
      where c.slug = ${query.city} and private.activity_is_listed(a.id)
        -- Open map data with no hours and no day parts waits until someone fills them in.
        and (cardinality(a.day_parts) > 0 or a.open_rule is not null)
        ${filters(tx, query, young)}
      order by a.last_checked desc nulls last, a.title, a.id
      -- One past the limit, to know whether the cut leaves something out.
      limit ${query.limit + 1}`);
    const kept = await adviseByArea(deps, "activities", rows.slice(0, query.limit));
    return { activities: kept.map(({ item, note }) => (note ? { ...card(item), advisory: note } : card(item))), hasMore: rows.length > query.limit };
  }),

  getActivity: handler("getActivity", async ({ deps, auth, params, c }) => {
    const found = await deps.db.service(null, async (tx) => {
      const [row] = await tx<DetailRow[]>`
        select ${CARD(tx)}, pl.id as place_id,
          a.day_parts, a.duration_min_minutes, a.duration_max_minutes, a.best_at, a.booking_method, a.booking_url,
          a.setting, a.group_min, a.group_max, ${AGE(tx)} as age_limit, a.good_with_kids
        from public.activities a
        ${JOINS(tx)}
        where a.id = ${params.activityId} and private.activity_is_listed(a.id)`;
      if (!row) return null;
      // A person's or staff member's own source is never named.
      const sources = await tx<{ name: string; url: string | null; checkedAt: Date | null }[]>`
        select case when s.type in ('user', 'staff', 'form') then 'Plansy' else s.name end as name,
          case when s.type in ('user', 'staff', 'form') then null else l.url end as url,
          l.last_checked as checked_at
        from public.activity_sources l
        join public.sources s on s.id = l.source_id
        where l.activity_id = ${row.id} and not s.paused and not s.opted_out
        order by l.last_checked desc, s.name`;
      return { row, sources };
    });
    if (!found) throw notFound("That thing to do isn't listed.");
    if (isAdult(found.row.ageLimit) && (await leaveOut18(deps, auth?.userId, c))) throw notFound("That thing to do is 18+, and you told us you're under 18.");
    const { row, sources } = found;
    return {
      activity: {
        ...card(row),
        placeId: row.placeId,
        location: card(row).location,
        dayParts: row.dayParts,
        durationMinMinutes: row.durationMinMinutes,
        durationMaxMinutes: row.durationMaxMinutes,
        bestAt: row.bestAt,
        bookingMethod: row.bookingMethod,
        bookingUrl: row.bookingUrl,
        setting: row.setting,
        groupMin: row.groupMin,
        groupMax: row.groupMax,
        ageLimit: row.ageLimit,
        goodWithKids: row.goodWithKids,
        sources: sources.map((s) => ({ name: s.name, url: s.url, checkedAt: iso(s.checkedAt) })),
      },
    };
  }),
};
