import type { CapRole, TypeDef } from "./catalogue";
import { ALL_TYPES, capTypes, typeDef } from "./catalogue";
import type { Tx } from "./db";
import { type Counts, type Facts, type PlanFacts, type Pref } from "./policy";
import type { PlanAsk, RenderCtx, RenderPlan } from "./templates";
import { DEFAULT_TZ, parseQuietRange, startOfLocalDay } from "./time";
import { remindLimitFor } from "@tonightly/contracts";

/** A notification row as services/notify reads it. */
export interface Row {
  id: string;
  userId: string;
  type: string;
  payload: Record<string, unknown>;
  state: string;
  channel: string | null;
  class: string | null;
  attempts: number;
  createdAt: Date;
  deliverAfter: Date | null;
  claimedAt: Date | null;
  dedupeKey: string | null;
}

/** A phone with the app. Web push is not Expo's; web devices are left alone (V1). */
export interface Device {
  id: string;
  pushToken: string;
  platform: string;
}

export interface Loaded {
  facts: Facts;
  ctx: RenderCtx;
  devices: Device[];
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAVED_PLACE_TYPES = new Set(["favourite_place_event", "opening_soon", "deal_alert"]);
/** What a host hears about one guest. */
const PARTY_GUEST_NEWS = new Set(["party_join_request", "party_rsvp"]);
/** pt28: a table or ticket the person asked about freed up. */
const FREED_UP = "freed_up";

/** The places, events and things to do a message offers. A plan's own messages offer nothing, so they are never held back. */
export function offeredIds(type: string, payload: Record<string, unknown> | null): string[] {
  if (type !== FREED_UP && typeDef(type)?.group !== "ideas") return [];
  const p = payload ?? {};
  const ideas = Array.isArray(p.ideas) ? (p.ideas as { id?: unknown }[]).map((i) => i?.id) : [];
  return [p.placeId, p.eventId, ...ideas].filter((x): x is string => typeof x === "string" && uuid.test(x));
}

/** Of these, the ones that are 18+ or stricter (or at such a venue), when this person says they are under 18. Otherwise none. */
export async function keptFrom(tx: Tx, userId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await tx<{ id: string }[]>`
    select x.id from (
      select p.id, p.age_limit from public.places p where p.id = any(${ids}::uuid[])
      union all
      select e.id, greatest(e.age_limit, p.age_limit) from public.events e left join public.places p on p.id = e.place_id where e.id = any(${ids}::uuid[])
      union all
      select a.id, greatest(a.age_limit, p.age_limit) from public.activities a left join public.places p on p.id = a.place_id where a.id = any(${ids}::uuid[])) x
     where x.age_limit >= 18 and private.said_under_18(${userId}::uuid)`;
  return new Set(rows.map((r) => r.id));
}

export const idIn = (p: Record<string, unknown>, k: string): string | null => {
  const v = p[k];
  return typeof v === "string" && uuid.test(v) ? v : null;
};
const dateIn = (p: Record<string, unknown>, k: string): Date | null => {
  const v = p[k];
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
};

const DAY = 86_400_000;
/** A send in flight longer than this is taken back (the worker died). */
export const LEASE_MS = 5 * 60_000;

/**
 * What a friend may do on this plan, by the same rules as apps/api. Older-flow plans (no `loop`)
 * read `simple` but let everyone pitch and vote.
 */
function askOf(r: { mode: string; shape: string; loop: boolean; suggestAnother: boolean; iDecide: boolean; hasPlaces: boolean }): PlanAsk {
  if (r.iDecide) return "see_plan";
  if (!r.loop) return "vote";
  if (r.shape === "rsvp" || r.shape === "pick_time") return "see_plan";
  if (r.mode !== "simple") return "vote";
  if (r.suggestAnother) return "pick_or_add";
  return r.hasPlaces ? "pick" : "see_plan";
}

/**
 * Everything the policy and the template need about one notification, read in the same
 * transaction that will claim it. Each query passes `now` from the caller's clock.
 */
export async function loadFacts(tx: Tx, row: Row, def: TypeDef, now: Date): Promise<Loaded> {
  const p = row.payload ?? {};
  const planId = idIn(p, "planId");

  const [user] = await tx<{ status: string; deletedAt: Date | null; kind: string; tz: string }[]>`
    select u.status, u.deleted_at, u.kind, coalesce(c.time_zone, ${DEFAULT_TZ}) as tz
      from public.users u left join public.cities c on c.id = u.city_id where u.id = ${row.userId}`;

  const consents = await tx<{ type: string; granted: boolean; wordingVersion: string }[]>`
    select distinct on (type) type, granted, wording_version from public.consents
     where user_id = ${row.userId} and type in ('notifications', 'whatsapp_reminders', 'marketing')
     order by type, seq desc`;
  const consent = (t: string) => consents.find((c) => c.type === t)?.granted ?? null;

  const prefRows = await tx<{ type: string; push: boolean; whatsapp: boolean; quietHours: string | null; mutedCrews: string[] }[]>`
    select type, push, whatsapp, quiet_hours::text as quiet_hours, muted_crews from public.notification_prefs
     where user_id = ${row.userId} and type in (${ALL_TYPES}, ${row.type})`;
  const toPref = (t: string): Pref | null => {
    const r = prefRows.find((x) => x.type === t);
    return r ? { push: r.push, whatsapp: r.whatsapp, quiet: parseQuietRange(r.quietHours), mutedCrews: r.mutedCrews ?? [] } : null;
  };

  const devices = await tx<Device[]>`
    select id, push_token, platform from public.devices
     where user_id = ${row.userId} and platform in ('ios', 'android') and last_seen > ${new Date(now.getTime() - 90 * DAY)}
     order by last_seen desc limit 10`;

  const [wa] = await tx<{ optedOut: boolean }[]>`
    select opted_out from public.whatsapp_contacts where user_id = ${row.userId}
     order by opted_out desc, last_inbound_at desc nulls last limit 1`;

  let plan: PlanFacts | null = null;
  let renderPlan: RenderPlan | null = null;
  let tz = user?.tz ?? DEFAULT_TZ;
  let isOrganiser = false;
  if (planId) {
    const [r] = await tx<{
      id: string; kind: "plan" | "party"; title: string | null; occasion: string | null; status: string; planDate: string | null;
      deadline: Date | null; organiserId: string; start: Date | null; tz: string; placeName: string | null; organiserFirstName: string | null;
      memberState: string | null; memberApproved: boolean | null; rsvpGoing: boolean | null; guestAnswer: string | null; guestAccepted: boolean | null; guestDeclined: boolean | null; inCount: number; votedCount: number; partySize: number | null;
      remindRank: number | null; eventOff: boolean | null;
      mode: string; shape: string; loop: boolean; suggestAnother: boolean; iDecide: boolean; coOrganiser: boolean; hasPlaces: boolean;
    }[]>`
      select p.id, p.kind, p.title, p.occasion, p.status, p.plan_date::text as plan_date, p.deadline, p.organiser_id,
             coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window)) as start,
             coalesce(ct.time_zone, ${DEFAULT_TZ}) as tz,
             (select coalesce(pl.name, ev.title, ac.title) from public.pitches pi
                left join public.places pl on pl.id = pi.place_id left join public.events ev on ev.id = pi.event_id
                left join public.activities ac on ac.id = pi.activity_id and private.activity_is_listed(ac.id)
               where pi.id = p.decided_pitch_id) as place_name,
             (select ev.status in ('cancelled', 'postponed') from public.pitches pi join public.events ev on ev.id = pi.event_id
               where pi.id = p.decided_pitch_id) as event_off,
             (select o.first_name from public.users o where o.id = p.organiser_id and o.deleted_at is null
                 and not private.is_blocked_between(o.id, ${row.userId}::uuid)) as organiser_first_name,
             m.state as member_state, m.join_approved as member_approved,
             rs.accepted and rs.answer = 'going' as rsvp_going,
             rs.answer as guest_answer, rs.accepted as guest_accepted, rs.declined as guest_declined,
             (select count(*)::int from public.plan_members x where x.plan_id = p.id and x.join_approved and x.state = 'in') as in_count,
             (select count(distinct v.user_id)::int from public.votes v
                join public.plan_members vm on vm.plan_id = v.plan_id and vm.user_id = v.user_id and vm.join_approved and vm.state = 'in'
               where v.plan_id = p.id) as voted_count,
             b.party_size,
             p.mode, p.shape,
             coalesce(p.settings ->> 'loop' = 'v2', false) as loop,
             coalesce(p.settings -> 'suggest_another' = 'true'::jsonb, false) as suggest_another,
             coalesce(jsonb_typeof(p.settings -> 'i_decide') = 'object', false) as i_decide,
             coalesce(p.co_organiser_id = ${row.userId}, false) as co_organiser,
             exists (select 1 from public.pitches x where x.plan_id = p.id and x.status = 'active') as has_places,
             -- pb2b: the recipient's place in the reminder order: the organiser first, then by when added.
             -- Members who said no are not counted, so the next person moves up.
             (select q.rk from (select x.user_id, row_number() over (order by (x.user_id = p.organiser_id) desc, x.created_at, x.user_id)::int as rk
                                  from public.plan_members x
                                 where x.plan_id = p.id and x.join_approved and x.state <> 'out') q
               where q.user_id = ${row.userId}) as remind_rank
        from public.plans p
        left join public.cities ct on ct.id = p.city_id
        left join public.plan_members m on m.plan_id = p.id and m.user_id = ${row.userId}
        left join public.party_rsvps rs on p.kind = 'party' and rs.plan_id = p.id and rs.user_id = ${row.userId}
             and not private.is_blocked_between(p.organiser_id, ${row.userId}::uuid)
        left join lateral (select bk.confirmed_slot, bk.party_size from public.bookings bk
                            where bk.plan_id = p.id and bk.state in ('confirmed', 'completed') and bk.confirmed_slot is not null
                            order by bk.updated_at desc limit 1) b on true
       where p.id = ${planId}`;
    if (r) {
      tz = r.tz;
      isOrganiser = r.organiserId === row.userId;
      // A party guest is "in" through an accepted RSVP, without a plan_members row.
      const member = r.memberState
        ? { state: r.memberState, approved: r.memberApproved ?? false }
        : r.rsvpGoing
          ? { state: "in", approved: true }
          : isOrganiser
            ? { state: "in", approved: true }
            : null;
      const partyGuest = r.guestAnswer === null ? null : {
        standing: r.guestAccepted ? ("let_in" as const) : r.guestDeclined ? ("refused" as const) : ("waiting" as const),
        coming: r.guestAnswer !== "cant",
      };
      const start = r.start;
      // A reminder carries the start it was made for; if the Plan moved, it is not for this time.
      const madeFor = dateIn(p, "start");
      const startMoved = madeFor !== null && (start === null || Math.abs(madeFor.getTime() - start.getTime()) > 60_000);
      // pb2b: nobody is on Plus yet (no payment exists), so every organiser's plan is Free.
      plan = { status: r.status, start, date: r.planDate, member, partyGuest, noNotSent: p.noNotSent === true, isOrganiser, startMoved, eventOff: r.eventOff === true, remind: { rank: r.remindRank, limit: remindLimitFor("free") } };
      const ask = askOf(r);
      renderPlan = {
        id: r.id, kind: r.kind, title: r.title, occasion: r.occasion, start, deadline: r.deadline, placeName: r.placeName,
        organiserFirstName: r.organiserFirstName, inCount: r.inCount, votedCount: r.votedCount, partySize: r.partySize,
        ask, canAddPlaces: isOrganiser || r.coOrganiser || ask === "vote" || ask === "pick_or_add",
      };
    }
  }

  const counts = await countSent(tx, row, def, now, tz, isOrganiser ? "organiser" : "friend");

  const personId = idIn(p, "userId");
  const [person] = personId ? await tx<{ firstName: string | null }[]>`select first_name from public.users where id = ${personId}` : [];
  const placeId = idIn(p, "placeId");
  const [place] = placeId
    ? await tx<{ id: string; name: string; areaName: string | null }[]>`
        select pl.id, pl.name, a.name as area_name from public.places pl left join public.areas a on a.id = pl.area_id where pl.id = ${placeId}`
    : [];
  const eventId = idIn(p, "eventId");
  const [event] = eventId
    ? await tx<{ id: string; title: string; start: Date; placeName: string | null }[]>`
        select e.id, e.title, e.starts_at as start, pl.name as place_name from public.events e
          left join public.places pl on pl.id = e.place_id where e.id = ${eventId}`
    : [];
  // Alerts that come from a saved (or visited) place are dropped if it was taken down while queued.
  // A freed table or ticket (pt28) also when the person switched the alert off, or the place stopped
  // taking Plansy bookings.
  const alertId = row.type === FREED_UP ? idIn(p, "alertId") : null;
  const [target] = SAVED_PLACE_TYPES.has(row.type)
    ? await tx<{ gone: boolean }[]>`
        select (${placeId}::uuid is not null and not private.place_is_live(${placeId}::uuid))
            -- An event cancelled, moved, sold out or started since the alert was queued is not sent.
            or (${eventId}::uuid is not null and not private.event_on_sale_for_alert(${eventId}::uuid)) as gone`
    : row.type === FREED_UP
      ? await tx<{ gone: boolean }[]>`
          select ${alertId}::uuid is null
              or not exists (select 1 from public.freed_alerts a where a.id = ${alertId}::uuid and a.user_id = ${row.userId} and a.off_at is null)
              or (${placeId}::uuid is not null and not private.place_takes_plansy_bookings(${placeId}::uuid))
              -- A ticket: still on sale, still listed, and no takedown request on the event or its venue.
              or (${eventId}::uuid is not null and not private.event_on_sale_for_alert(${eventId}::uuid)) as gone`
      : [];
  // News of one guest for the host: dropped once it is no longer so (they took the answer back, left, or were decided on).
  const [guestNews] = PARTY_GUEST_NEWS.has(row.type)
    ? await tx<{ gone: boolean }[]>`
        select not exists (select 1 from public.party_rsvps r join public.users u on u.id = r.user_id
                            where r.plan_id = ${planId}::uuid and r.user_id = ${personId}::uuid and u.deleted_at is null
                              and (${row.type} <> 'party_join_request' or (r.answer <> 'cant' and not r.accepted and not r.declined))) as gone`
    : [];
  // About somebody the person shares a block with, made after this was queued: dropped, as if it no longer applied.
  const [across] = await tx<{ yes: boolean }[]>`select private.notice_across_block(${row.userId}::uuid, ${row.type}, ${tx.json(p as never)}) as yes`;
  // Someone who says they are under 18 when it is sent is not offered an 18+ place, however old the message is.
  const kept = await keptFrom(tx, row.userId, offeredIds(row.type, p));
  const ideas = Array.isArray(p.ideas) ? (p.ideas as { id?: unknown }[]).filter((i) => !kept.has(String(i?.id))) : null;
  const tooYoung = kept.size > 0 && !ideas?.length;
  const crewId = idIn(p, "crewId");
  const [crew] = crewId ? await tx<{ id: string; name: string }[]>`select id, name from public.crews where id = ${crewId} and deleted_at is null` : [];

  const facts: Facts = {
    now,
    tz,
    def,
    createdAt: row.createdAt,
    expiresAt: dateIn(p, "expiresAt"),
    crewId,
    whatsappRefused: p.whatsappRefused === true,
    user: user
      ? { status: user.status, deleted: user.deletedAt !== null, kind: user.kind === "guest" ? "guest" : "member" }
      : { status: "deleted", deleted: true, kind: "member" },
    consent: {
      notifications: consent("notifications"),
      whatsapp: consent("whatsapp_reminders"),
      marketing: consent("marketing"),
      notificationsWording: consents.find((c) => c.type === "notifications")?.wordingVersion ?? null,
      whatsappWording: consents.find((c) => c.type === "whatsapp_reminders")?.wordingVersion ?? null,
    },
    prefs: { all: toPref(ALL_TYPES), type: toPref(row.type) },
    devices: devices.length,
    whatsapp: { linked: wa !== undefined, optedOut: wa?.optedOut ?? false },
    plan,
    targetGone: (target?.gone ?? false) || (guestNews?.gone ?? false) || tooYoung || across?.yes === true,
    counts,
  };
  const ctx: RenderCtx = {
    type: row.type,
    payload: kept.size > 0 && ideas ? { ...p, ideas } : p,
    now,
    tz,
    recipientIsOrganiser: isOrganiser,
    plan: renderPlan,
    place: place ?? null,
    event: event ?? null,
    crew: crew ?? null,
    personFirstName: person?.firstName ?? null,
  };
  return { facts, ctx, devices };
}

/**
 * What the person has had: messages sent or in flight on push or WhatsApp, today (their city's
 * day), in the last 7 days, and of the same type in that type's window. Rows waiting for the
 * WhatsApp worker count. Rows from a crashed send
 * still count while their lease runs, so two workers cannot both use the last slot.
 */
export async function countSent(tx: Tx, row: Row, def: TypeDef, now: Date, tz: string, role: CapRole = "friend"): Promise<Counts> {
  const counts = await countWindows(tx, row, def, now, tz);
  const planCap = await countPlanCap(tx, row, def, now, role);
  return planCap ? { ...counts, planCap } : counts;
}

/**
 * The per-plan cap's count (plan/12 1.7): the capped messages of this person's role that this
 * person has had for this plan, ever (a plan made ahead has messages weeks apart, so no time window).
 * Only sent or in-flight rows count: queued, failed and suppressed rows do not use up the cap.
 * Null when the message is not capped or names no plan.
 */
async function countPlanCap(tx: Tx, row: Row, def: TypeDef, now: Date, role: CapRole): Promise<Counts["planCap"] | null> {
  const planId = idIn(row.payload ?? {}, "planId");
  if (typeof def.planCap !== "object" || !planId) return null;
  const { counted, change } = capTypes(role);
  const leaseFrom = new Date(now.getTime() - LEASE_MS);
  const rows = await tx<{ type: string; n: number }[]>`
    select n.type, count(*)::int as n from public.notifications n
     where n.user_id = ${row.userId} and n.id <> ${row.id} and n.payload ->> 'planId' = ${planId}
       and n.type in ${tx(counted)} and n.channel in ('push', 'whatsapp')
       and (n.state in ('sent', 'delivered', 'opened', 'whatsapp_queued') or (n.state = 'sending' and n.claimed_at > ${leaseFrom}))
     group by n.type`;
  return {
    counted: rows.reduce((s, r) => s + r.n, 0),
    changes: rows.filter((r) => change.includes(r.type)).reduce((s, r) => s + r.n, 0),
  };
}

async function countWindows(tx: Tx, row: Row, def: TypeDef, now: Date, tz: string): Promise<Counts> {
  const samePlan = def.perType?.samePlan ? idIn(row.payload ?? {}, "planId") : null;
  const dayStart = startOfLocalDay(now, tz);
  const weekStart = new Date(now.getTime() - 7 * DAY);
  const typeStart = new Date(now.getTime() - (def.perType?.windowDays ?? 0) * DAY);
  const from = new Date(Math.min(weekStart.getTime(), typeStart.getTime(), dayStart.getTime()));
  const leaseFrom = new Date(now.getTime() - LEASE_MS);
  const [c] = await tx<Counts[]>`
    select count(*) filter (where t >= ${dayStart})::int as today,
           count(*) filter (where t >= ${dayStart} and class in ('plan', 'alert'))::int as today_capped,
           count(*) filter (where t >= ${weekStart})::int as week,
           count(*) filter (where t >= ${typeStart} and type = ${row.type}
                              and (${samePlan}::text is null or plan_id = ${samePlan}::text))::int as same_type
      from (select coalesce(n.sent_at, n.claimed_at) as t, n.class, n.type, n.payload ->> 'planId' as plan_id from public.notifications n
             where n.user_id = ${row.userId} and n.id <> ${row.id} and n.channel in ('push', 'whatsapp')
               and (n.state in ('sent', 'delivered', 'opened', 'whatsapp_queued') or (n.state = 'sending' and n.claimed_at > ${leaseFrom}))
               -- No upper bound: a send recorded by another worker whose clock is a little ahead still counts.
               and coalesce(n.sent_at, n.claimed_at) >= ${from}) x`;
  return c!;
}
