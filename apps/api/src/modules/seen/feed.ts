/**
 * The Seen feed (plan/13 V13, docs/product/05 "Friends"): Takes and shared visits from your people.
 *
 * Your people are exactly: those you follow, and those who share a live crew with you. A crew does
 * not count when either of you joined it by its invite link. Never you, never anyone across a block,
 * never a web guest, a suspended or a deleted account. Nobody else ever shows, so a new user with no follows and no crew gets an empty feed marked `coldStart` (the screen
 * then offers crews and an invite link), never strangers.
 *
 * On top of that, each author's own privacy choice holds: rows are listed as the viewer, under
 * row-level security, with `private.audience_allows` (Takes default to everyone, visits to friends,
 * that is mutual follows). Only visits the person marked `shared` show, and never a visit from a
 * party (who went to a party stays private, B31). A visit names how many others went, never who.
 */
import { saidUnder18 } from "../../lib/age";
import type { Deps } from "../../deps";
import { isoReq, type Tx } from "../../lib/db";
import { readTake } from "../takes/views";
import { SEEN_PAGE, type SeenFeed, type SeenItem } from "./contract";

export interface CircleMember {
  id: string;
  followed: boolean;
  /** A crew you share, for "In your crew X" (the first by name). Null when none. */
  crew: string | null;
}

/** The people whose Takes and visits the viewer may see in Seen. */
export async function circleOf(tx: Tx, viewer: string): Promise<CircleMember[]> {
  return tx<CircleMember[]>`
    with c as (
      select f.followed_id as id, true as followed, null::text as crew
        from public.follows f where f.follower_id = ${viewer}
      union all
      select b.user_id, false, cr.name
        from public.crew_members a
        join public.crew_members b on b.crew_id = a.crew_id and b.user_id <> a.user_id
        join public.crews cr on cr.id = a.crew_id and cr.deleted_at is null
       where a.user_id = ${viewer}
         and a.joined_via is distinct from 'link' and b.joined_via is distinct from 'link')
    select c.id, bool_or(c.followed) as followed, min(c.crew) as crew
      from c join public.users u on u.id = c.id
     where c.id <> ${viewer}
       and u.kind = 'member' and u.status = 'active' and u.deleted_at is null
       and not private.is_blocked_between(${viewer}::uuid, u.id)
     group by c.id`;
}

interface Row {
  kind: "take" | "visit";
  id: string;
}

interface VisitRow {
  id: string;
  userId: string;
  placeId: string | null;
  eventId: string | null;
  visitDate: string;
  createdAt: Date;
  name: string | null;
  category: string | null;
  subcategory: string | null;
  locality: string | null;
  withCount: number;
  party: boolean;
  handle: string | null;
  firstName: string | null;
  photoPath: string | null;
}

function why(m: CircleMember | undefined): string | null {
  if (!m || m.followed || !m.crew) return null;
  return `In your crew ${m.crew}`;
}

/** One page of Seen for the viewer. */
export async function seenFeed(deps: Deps, viewer: string, page: number): Promise<SeenFeed> {
  const circle = await deps.db.service(viewer, (tx) => circleOf(tx, viewer));
  if (circle.length === 0) return { items: [], coldStart: true, nextPage: null };
  const ids = circle.map((m) => m.id);
  const byId = new Map(circle.map((m) => [m.id, m]));

  const young = await deps.db.service(viewer, (tx) => saidUnder18(tx, viewer));
  // Listed as the viewer: row-level security and each author's audience setting decide what shows.
  const rows = await deps.db.asUser(viewer, (tx) => tx<Row[]>`
    select x.kind, x.id from (
      select 'take'::text as kind, k.id, k.created_at as at
        from public.takes k
       where k.author_id = any (${ids}::uuid[]) and k.deleted_at is null and k.status = 'live'
         and private.audience_allows(k.author_id, 'takes')
         and (
           exists (select 1 from public.places lp where lp.id = k.place_id and lp.listing_status = 'live')
           or exists (select 1 from public.events le
                      where le.id = k.event_id and le.listing_status = 'live'
                        and (le.place_id is null
                             or exists (select 1 from public.places lv where lv.id = le.place_id and lv.listing_status = 'live'))))
      union all
      select 'visit'::text, v.id, v.created_at
        from public.visits v
       where v.user_id = any (${ids}::uuid[]) and v.shared
         and private.audience_allows(v.user_id, 'visits')
         and (
           exists (select 1 from public.places lp where lp.id = v.place_id and lp.listing_status = 'live')
           or exists (select 1 from public.events le
                      where le.id = v.event_id and le.listing_status = 'live'
                        and (le.place_id is null
                             or exists (select 1 from public.places lv where lv.id = le.place_id and lv.listing_status = 'live'))))
    ) x
    ${young ? tx`where not exists (
      select 1 from (select k.place_id, k.event_id from public.takes k where x.kind = 'take' and k.id = x.id
                     union all select v.place_id, v.event_id from public.visits v where x.kind = 'visit' and v.id = x.id) t
        left join public.events te on te.id = t.event_id
        left join public.places tp on tp.id = coalesce(t.place_id, te.place_id)
       where greatest(te.age_limit, tp.age_limit) >= 18)` : tx``}
    order by x.at desc, x.id desc
    limit ${SEEN_PAGE + 1} offset ${page * SEEN_PAGE}`);
  const more = rows.length > SEEN_PAGE;
  const shown = rows.slice(0, SEEN_PAGE);

  const takeIds = shown.filter((r) => r.kind === "take").map((r) => r.id);
  const visitIds = shown.filter((r) => r.kind === "visit").map((r) => r.id);

  // Takes in the Takes module's own shape (photos, reactions, badge), read as the viewer again.
  const takes = new Map<string, NonNullable<Awaited<ReturnType<typeof readTake>>>>();
  for (const id of takeIds) {
    const t = await readTake(deps, viewer, id);
    if (t && t.author && byId.has(t.author.id)) takes.set(id, t);
  }

  const placeIds = [...takes.values()].flatMap((t) => (t.target.kind === "place" ? [t.target.placeId] : []));
  const eventIds = [...takes.values()].flatMap((t) => (t.target.kind === "event" ? [t.target.eventId] : []));

  const { targets, visits } = await deps.db.service(viewer, async (tx) => ({
    targets: await tx<{ id: string; name: string; category: string | null }[]>`
      select id, name, category from public.places where id = any (${placeIds}::uuid[])
      union all
      select id, title, category from public.events where id = any (${eventIds}::uuid[])`,
    visits: await tx<VisitRow[]>`
      select v.id, v.user_id, v.place_id, v.event_id, v.visit_date::text as visit_date, v.created_at,
             coalesce(p.name, e.title) as name, coalesce(p.category, e.category) as category,
             p.subcategory, coalesce(p.locality, ep.locality) as locality,
             (select count(*) from public.plan_members m
               where v.plan_id is not null and m.plan_id = v.plan_id and m.user_id <> v.user_id and m.state = 'in')::int as with_count,
             coalesce(pl.kind <> 'plan', false) as party,
             u.handle, u.first_name, u.photo_path
        from public.visits v
        join public.users u on u.id = v.user_id
        left join public.places p on p.id = v.place_id
        left join public.events e on e.id = v.event_id
        left join public.places ep on ep.id = e.place_id
        left join public.plans pl on pl.id = v.plan_id
       where v.id = any (${visitIds}::uuid[])`,
  }));
  const target = new Map(targets.map((t) => [t.id, t]));
  const visit = new Map(visits.map((v) => [v.id, v]));

  const items: SeenItem[] = [];
  for (const r of shown) {
    if (r.kind === "take") {
      const t = takes.get(r.id);
      if (!t) continue;
      const on = target.get(t.target.kind === "place" ? t.target.placeId : t.target.eventId);
      items.push({ kind: "take", id: t.id, at: t.createdAt, take: t, name: on?.name ?? "A place", category: on?.category ?? null, why: why(byId.get(t.author!.id)) });
    } else {
      const v = visit.get(r.id);
      if (!v || v.party || !byId.has(v.userId)) continue;
      items.push({
        kind: "visit",
        id: v.id,
        at: isoReq(v.createdAt),
        who: { id: v.userId, handle: v.handle, firstName: v.firstName, photoPath: v.photoPath },
        target: v.placeId ? { kind: "place", placeId: v.placeId } : { kind: "event", eventId: v.eventId! },
        name: v.name ?? "A place",
        category: v.category,
        meta: [v.subcategory, v.locality].filter(Boolean).join(" · ") || null,
        withCount: v.withCount,
        visitDate: v.visitDate,
        why: why(byId.get(v.userId)),
      });
    }
  }
  return { items, coldStart: false, nextPage: more ? page + 1 : null };
}
