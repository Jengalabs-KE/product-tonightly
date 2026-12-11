import type { Activity } from "@tonightly/contracts";
import { iso, type Tx } from "../../lib/db";
import { notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";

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
}

interface DetailRow extends CardRow {
  placeId: string | null;
  lat: number | null;
  lng: number | null;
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
});

const CARD = (tx: Tx) => tx`
  a.id, a.title, a.kind, k.name as kind_name, ar.name as area_name, pl.name as place_name,
  a.price_min_minor, a.price_max_minor, a.currency, a.last_checked as checked_at`;

const JOINS = (tx: Tx) => tx`
  left join public.categories k on k.slug = a.kind
  left join public.areas ar on ar.id = a.area_id
  left join public.places pl on pl.id = a.place_id and pl.listing_status = 'live'`;

export const activityHandlers: Handlers = {
  listActivities: handler("listActivities", async ({ deps, query }) => {
    const rows = await deps.db.service(null, (tx) => tx<CardRow[]>`
      select ${CARD(tx)}
      from public.activities a
      join public.cities c on c.id = a.city_id
      ${JOINS(tx)}
      where c.slug = ${query.city} and private.activity_is_listed(a.id)
        -- Open map data with no hours and no day parts waits until someone fills them in.
        and (cardinality(a.day_parts) > 0 or a.open_rule is not null)
      order by a.last_checked desc nulls last, a.title, a.id
      limit ${query.limit}`);
    return { activities: rows.map(card) };
  }),

  getActivity: handler("getActivity", async ({ deps, params }) => {
    const found = await deps.db.service(null, async (tx) => {
      const [row] = await tx<DetailRow[]>`
        select ${CARD(tx)}, pl.id as place_id,
          extensions.st_y(a.point::extensions.geometry) as lat, extensions.st_x(a.point::extensions.geometry) as lng,
          a.day_parts, a.duration_min_minutes, a.duration_max_minutes, a.best_at, a.booking_method, a.booking_url,
          a.setting, a.group_min, a.group_max, a.age_limit, a.good_with_kids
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
    const { row, sources } = found;
    return {
      activity: {
        ...card(row),
        placeId: row.placeId,
        location: row.lat === null || row.lng === null ? null : { lat: row.lat, lng: row.lng },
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
