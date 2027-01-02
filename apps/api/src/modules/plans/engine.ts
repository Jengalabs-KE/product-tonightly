/**
 * The bridge between the database and @tonightly/huddle-engine.
 *
 * `loadPlanState` reads everything the engine needs, including every member's private needs and
 * sensitive profile. It runs only with the service key, inside the API or the worker, and its
 * output never goes to a client as it is: `publicResult` keeps the group-level parts only
 * (plan/01 3.3 step 5, supabase/README "Columns the whole Plan can read").
 */
import {
  closedDuring,
  CONCIERGE,
  DEFAULT_CONFIG,
  fromHuddleWord,
  isPersonal,
  type Bookability,
  type Closed,
  type Member,
  type Pitch as EnginePitch,
  type PitchSource as EnginePitchSource,
  type Place as EnginePlace,
  type Plan as EnginePlan,
  type Result,
  type TimeAnswer,
  type TimeRange as EngineRange,
  type Vote as EngineVote,
  type Occasion,
} from "@tonightly/huddle-engine";
import { isPlaceStale } from "@tonightly/contracts";
import { estimateMinutes } from "@tonightly/geo";
import type { Tx } from "../../lib/db";
import { notFound } from "../../lib/errors";

export const ENGINE_VERSION = "huddle-engine@0.1.0";
export const WEIGHTS_VERSION = "default@0.1.0";

export interface PlanRow {
  id: string;
  title: string | null;
  occasion: string | null;
  kind: "plan" | "party";
  status: string;
  crewId: string | null;
  cityId: string | null;
  areaId: string | null;
  organiserId: string | null;
  planDate: string | null;
  wStart: Date | null;
  wEnd: Date | null;
  aStart: Date | null;
  aEnd: Date | null;
  deadline: Date | null;
  extended: boolean;
  settings: Record<string, unknown>;
  linkCode: string | null;
  keycode: string | null;
  maxMembers: number;
  stateVersion: number;
  createdAt: Date;
  timeZone: string | null;
  citySlug: string | null;
  /** Group loop (G2 columns). A B09 Plan reads as simple / pick_place but has `loop` false. */
  mode: "simple" | "open";
  shape: "pick_place" | "pick_time" | "pick_both" | "rsvp";
  coOrganiserId: string | null;
  headCount: number | null;
  lockReason: string | null;
  decidedPitchId: string | null;
  rsvpBy: Date | null;
}

/** A Plan on the group loop of plan/12 (G3), rather than the B09 flow. */
export const isLoop = (row: Pick<PlanRow, "settings">) => row.settings.loop === "v2";

/** True when only the organiser and co-organiser may add places. For group-loop plans. */
export const organiserOnly = (row: Pick<PlanRow, "shape" | "mode" | "settings">) =>
  row.shape === "rsvp" || row.shape === "pick_time" || (row.mode === "simple" && row.settings.suggest_another !== true);

export async function lockPlanRow(tx: Tx, planId: string, forUpdate: boolean): Promise<PlanRow> {
  const rows = await tx<PlanRow[]>`
    select p.id, p.title, p.occasion, p.kind, p.status, p.crew_id, p.city_id, p.area_id, p.organiser_id,
           to_char(p.plan_date, 'YYYY-MM-DD') as plan_date,
           lower(p.proposed_window) as w_start, upper(p.proposed_window) as w_end,
           lower(p.agreed_window) as a_start, upper(p.agreed_window) as a_end,
           p.deadline, p.extended, p.settings, p.link_code, p.keycode, p.max_members, p.state_version, p.created_at,
           c.time_zone, c.slug as city_slug, p.mode, p.shape, p.co_organiser_id, p.head_count, p.lock_reason,
           p.decided_pitch_id, p.rsvp_by
      from public.plans p left join public.cities c on c.id = p.city_id
     where p.id = ${planId} ${forUpdate ? tx`for update of p` : tx``}`;
  if (!rows[0]) throw notFound("No such Plan.");
  return rows[0];
}

export const OPEN_STATUSES = ["draft", "gathering", "voting"] as const;
export const isOpen = (status: string) => (OPEN_STATUSES as readonly string[]).includes(status);

/**
 * SQL: the pitch's place, event or thing to do has been hidden or taken down since it was added.
 * `a` is the name `public.pitches` goes by in the query. Needs the service role.
 */
export const pitchGone = (tx: Tx, a: "p" | "x" | "pitches") => tx`(
  (${tx(`${a}.place_id`)} is not null and not private.place_is_live(${tx(`${a}.place_id`)}))
  or (${tx(`${a}.event_id`)} is not null and not private.event_is_live(${tx(`${a}.event_id`)}))
  or (${tx(`${a}.activity_id`)} is not null and not private.activity_is_listed(${tx(`${a}.activity_id`)})))`;

const ms = (d: Date) => d.getTime();

/**
 * Who pitched, for the engines. Only `by_tilly` makes it Tilly's. A person's pitch with no user is a
 * guest's, also after the guest was removed (then the row names nobody).
 */
export const pitcherOf = (p: Pick<PoolRow, "id" | "byTilly" | "pitchedBy" | "guestId">): string =>
  p.byTilly ? CONCIERGE : (p.pitchedBy ?? `guest:${p.guestId ?? p.id}`);
const SOURCE_MAP: Record<string, EnginePitchSource> = {
  search: "search",
  feed: "feed",
  saved: "favourites",
  right_now: "right_now",
  link_paste: "link",
  tilly: "concierge",
};
const BOOKABILITY: Record<string, Bookability> = {
  whatsapp: "whatsapp_fast",
  partner: "instant",
  tickets: "instant",
  call: "call",
  walk_in: "walkin_queue",
};

export function enginePlan(row: PlanRow, members: MemberRow[], answers: Record<string, TimeAnswer>): EnginePlan {
  const s = row.settings;
  const plan: EnginePlan = {
    id: row.id,
    organiserId: row.organiserId ?? "",
    occasion: (row.occasion ?? "dinner") as Occasion,
    createdAt: ms(row.createdAt),
    suggestedWindow: { start: ms(row.wStart ?? row.createdAt), end: ms(row.wEnd ?? new Date(ms(row.createdAt) + 3 * 3600_000)) },
    answers,
    memberIds: members.map((m) => m.userId),
    unanswered: members.filter((m) => m.state === "invited").map((m) => m.userId),
    conciergePicks: s.tilly_picks !== false,
    extended: row.extended,
  };
  if (row.crewId) plan.crewId = row.crewId;
  if (row.aStart && row.aEnd) plan.agreedWindow = { start: ms(row.aStart), end: ms(row.aEnd) };
  if (row.deadline) plan.deadline = ms(row.deadline);
  if (typeof s.pitch_limit === "number") plan.pitchLimitOverride = s.pitch_limit;
  if (row.citySlug) plan.city = row.citySlug;
  return plan;
}

export interface MemberRow {
  userId: string;
  role: string;
  state: string;
  joinedAt: Date;
  updatedAt: Date;
}

export interface PoolRow {
  id: string;
  targetId: string;
  placeId: string | null;
  eventId: string | null;
  activityId: string | null;
  /** A thing to do that is hidden or taken down since it was pitched. */
  gone: boolean;
  pitchedBy: string | null;
  guestId: string | null;
  byTilly: boolean;
  source: string;
  reason: string | null;
  createdAt: Date;
}

export interface PlanState {
  row: PlanRow;
  plan: EnginePlan;
  members: MemberRow[];
  pool: EnginePitch[];
  poolRows: PoolRow[];
  votes: EngineVote[];
  now: number;
  /** Only when loaded with `withProfiles`. Server only. */
  profiles?: Member[];
  /**
   * pt38: limits of approved guests who are not out and have saved some. They count on every path
   * like a member's, but are never scored. Server only; no name goes with a need.
   */
  guestLimits?: Member[];
  places?: EnginePlace[];
  credits?: Record<string, number>;
  /** Start points (area centre or a point rounded to about 500 m). Server only, for travel times. */
  starts?: Map<string, { lat: number; lng: number }>;
}

/** Approved members, the time answers, active pitches and votes. No private data. */
export async function loadPlanState(
  tx: Tx,
  planId: string,
  opts: { forUpdate?: boolean; withProfiles?: boolean; placesFor?: "all" | string[] } = {},
): Promise<PlanState> {
  const row = await lockPlanRow(tx, planId, opts.forUpdate ?? false);
  const [{ now } = { now: Date.now() }] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  const members = await tx<MemberRow[]>`
    select user_id, role, state, created_at as joined_at, updated_at from public.plan_members
     where plan_id = ${planId} and join_approved order by created_at, user_id`;
  const avail = await tx<{ userId: string; answer: string; ranges: { s: string; e: string }[]; updatedAt: Date }[]>`
    select a.user_id, a.answer, a.updated_at,
           coalesce((select json_agg(json_build_object('s', lower(r), 'e', upper(r))) from unnest(a.ranges) r), '[]') as ranges
      from public.plan_availability a where a.plan_id = ${planId}`;
  const answers: Record<string, TimeAnswer> = {};
  for (const a of avail) {
    if (a.answer === "works") answers[a.userId] = { kind: "works" };
    else if (a.answer === "cant") answers[a.userId] = { kind: "cant", at: ms(a.updatedAt) };
    else answers[a.userId] = { kind: "custom", ranges: a.ranges.map((r) => ({ start: Date.parse(r.s), end: Date.parse(r.e) })) };
  }
  // "Can't make it" from the member state counts the same as the time answer.
  for (const m of members) if (m.state === "out") answers[m.userId] = { kind: "cant", at: ms(m.updatedAt) };
  const plan = enginePlan(row, members, answers);

  const allRows = await tx<PoolRow[]>`
    select p.id, coalesce(p.place_id, p.event_id, p.activity_id) as target_id, p.place_id, p.event_id, p.activity_id,
           ${pitchGone(tx, "p")} as gone,
           p.pitched_by, p.guest_id, p.by_tilly, p.source, p.reason, p.created_at
      from public.pitches p where p.plan_id = ${planId} and p.status = 'active' order by p.created_at, p.id`;
  // A pitch that is gone cannot win, nor be moved to by a re-pick. With every one gone the pool is
  // empty and nothing locks. A decided plan keeps the one it locked on as history.
  const poolRows = allRows.filter((p) => !p.gone || (!isOpen(row.status) && p.id === row.decidedPitchId));
  const pool: EnginePitch[] = poolRows.map((p) => {
    const pitch: EnginePitch = {
      id: p.id,
      placeId: p.targetId,
      by: pitcherOf(p),
      source: p.byTilly ? "concierge" : (SOURCE_MAP[p.source] ?? "search"),
      at: ms(p.createdAt),
    };
    if (!p.byTilly && !p.pitchedBy) pitch.guest = true;
    if (p.reason) pitch.reason = p.reason;
    return pitch;
  });
  const voteRows = await tx<{ userId: string; targetId: string; value: "love" | "in" | "maybe" | "pass"; castAt: Date }[]>`
    select v.user_id, coalesce(p.place_id, p.event_id, p.activity_id) as target_id, v.value, v.cast_at
      from public.votes v join public.pitches p on p.id = v.pitch_id
     where v.plan_id = ${planId} and p.id = any(${poolRows.map((p) => p.id)}::uuid[])`;
  const votes: EngineVote[] = voteRows.map((v) => ({ memberId: v.userId, placeId: v.targetId, value: fromHuddleWord(v.value), at: ms(v.castAt) }));

  const state: PlanState = { row, plan, members, pool, poolRows, votes, now };
  if (opts.withProfiles) {
    const loaded = await loadProfiles(tx, planId, members);
    state.profiles = loaded.profiles;
    state.starts = loaded.starts;
    state.guestLimits = await loadGuestLimits(tx, planId);
    if (row.crewId) {
      const cr = await tx<{ userId: string; fairnessCredit: number }[]>`
        select user_id, fairness_credit from public.crew_members where crew_id = ${row.crewId}`;
      state.credits = Object.fromEntries(cr.map((c) => [c.userId, Number(c.fairnessCredit)]));
    }
  }
  if (opts.placesFor) {
    const ids = opts.placesFor === "all" ? poolRows.map((p) => p.targetId) : opts.placesFor;
    state.places = await loadPlaces(tx, ids, plan.agreedWindow ?? plan.suggestedWindow, state.starts ?? new Map());
  }
  return state;
}

/**
 * Every member's limits for the engine: sensitive profile (allergies, diet, faith, spend) and the
 * private needs for this Plan (budget cap, "not tonight", start). Server only.
 */
export async function loadProfiles(
  tx: Tx,
  planId: string,
  members: MemberRow[],
): Promise<{ profiles: Member[]; starts: Map<string, { lat: number; lng: number }> }> {
  const rows = await tx<{
    userId: string;
    allergies: string[] | null;
    intolerances: string[] | null;
    diet: string[] | null;
    faithRules: string[] | null;
    usualSpendMinor: number | null;
    under18: boolean;
    capMinor: number | null;
    notTonight: string[] | null;
    cantTravelAreas: string[] | null;
    startAreaId: string | null;
    lat: number | null;
    lng: number | null;
  }[]>`
    -- pt38: each limit is decided on its own. A field the person said for this plan (even an empty
    -- list) wins; one they did not say follows their profile, so a later profile allergy still applies.
    -- Faith rules and intolerances always stay: they are never dropped silently.
    select m.user_id,
           case when sc.granted then coalesce(n.allergies, s.allergies) end as allergies,
           s.intolerances,
           case when sc.granted then coalesce(n.diet, s.diet) end as diet,
           s.faith_rules, s.usual_spend_minor,
           -- pxanyage: only what they said themselves, "I'm under 18" or a date of birth. No answer rules nothing out.
           private.said_under_18(m.user_id) as under_18,
           case when n.budget_cap_set then n.budget_cap_minor else coalesce(n.budget_cap_minor, case when coalesce(l.currency, 'KES') = 'KES' then l.max_spend_minor end) end as cap_minor,
           n.not_tonight,
           coalesce(n.cant_travel_areas, l.cant_travel_areas) as cant_travel_areas,
           coalesce(n.start_area_id, s.usual_start_areas[1]) as start_area_id,
           coalesce(extensions.st_y(n.start_point::extensions.geometry),
                    extensions.st_y(extensions.st_pointonsurface(a.polygon::extensions.geometry))) as lat,
           coalesce(extensions.st_x(n.start_point::extensions.geometry),
                    extensions.st_x(extensions.st_pointonsurface(a.polygon::extensions.geometry))) as lng
      from public.plan_members m
      join public.users u on u.id = m.user_id
      -- The sensitive profile counts only while its consent is a yes (it can be written straight
      -- through PostgREST, which does not check the consent).
      left join lateral (select c.granted from public.consents c where c.user_id = m.user_id and c.type = 'sensitive_profile'
                          order by c.seq desc limit 1) sc on true
      left join public.user_sensitive s on s.user_id = m.user_id and sc.granted
      -- The spending limit and the areas are not health or belief facts: they count without that yes.
      left join public.user_sensitive l on l.user_id = m.user_id
      left join public.plan_private_needs n on n.plan_id = m.plan_id and n.user_id = m.user_id
      left join public.areas a on a.id = coalesce(n.start_area_id, s.usual_start_areas[1])
     where m.plan_id = ${planId} and m.join_approved`;
  const byId = new Map(rows.map((r) => [r.userId, r]));
  const starts = new Map<string, { lat: number; lng: number }>();
  const profiles = members.map((m) => {
    const r = byId.get(m.userId);
    const member: Member = {
      id: m.userId,
      joinedAt: ms(m.joinedAt),
      diets: [...(r?.diet ?? []), ...(r?.faithRules ?? [])] as Member["diets"],
      allergies: [...(r?.allergies ?? []), ...(r?.intolerances ?? [])],
      taste: {},
      under18: r?.under18 ?? false,
      notTonight: r?.notTonight ?? [],
      cantTravelTo: r?.cantTravelAreas ?? [],
    };
    const budget: { usual?: number; cap?: number } = {};
    if (r?.usualSpendMinor != null) budget.usual = r.usualSpendMinor / 100;
    if (r?.capMinor != null) budget.cap = r.capMinor / 100;
    if (budget.usual !== undefined || budget.cap !== undefined) member.budget = budget;
    if (r?.startAreaId) member.startArea = r.startAreaId;
    if (r?.lat != null && r?.lng != null) starts.set(m.userId, { lat: r.lat, lng: r.lng });
    return member;
  });
  return { profiles, starts };
}

/**
 * pt38: the limits of guests who count. A guest who is out ("Can't go") no longer constrains, like a
 * member who is out; a guest the organiser has not approved is not in the plan. The guest's id is the
 * engine id; it never leaves the server and no name goes with a need.
 */
export async function loadGuestLimits(tx: Tx, planId: string): Promise<Member[]> {
  const rows = await tx<{ guestId: string; createdAt: Date; diet: string[]; allergies: string[]; maxSpendMinor: number | null; cantTravelAreas: string[] }[]>`
    select g.id as guest_id, g.created_at, l.diet, l.allergies, l.max_spend_minor, l.cant_travel_areas
      from public.plan_guests g join public.plan_guest_limits l on l.guest_id = g.id and l.plan_id = g.plan_id
     where g.plan_id = ${planId} and g.join_approved and g.state <> 'out' order by g.created_at, g.id`;
  return rows.map((r) => {
    const m: Member = {
      id: r.guestId,
      joinedAt: ms(r.createdAt),
      diets: r.diet as Member["diets"],
      allergies: r.allergies,
      taste: {},
      cantTravelTo: r.cantTravelAreas,
    };
    if (r.maxSpendMinor != null) m.budget = { cap: r.maxSpendMinor / 100 };
    return m;
  });
}

/** Offset of a time zone from UTC at an instant, in ms. */
export function zoneOffset(zone: string, at: number): number {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const p = Object.fromEntries(f.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!) - Math.floor(at / 1000) * 1000;
}

/**
 * Opening hours as time ranges around a window. Hours are JSON by weekday ("0" = Monday) with
 * "HH:MM-HH:MM" ranges in the place's local time; a range that ends before it starts runs past
 * midnight. `special` days replace the week on their date. Missing hours mean unknown (undefined), not closed.
 */
export function openingAround(hours: unknown, zone: string, window: EngineRange): EngineRange[] | undefined {
  if (!hours || typeof hours !== "object") return undefined;
  const h = hours as Record<string, unknown>;
  const KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const weekly = Object.keys(h).some((k) => /^[0-6]$/.test(k) || KEYS.includes(k));
  const special = new Map(
    (Array.isArray(h.special) ? (h.special as { date?: unknown; ranges?: unknown }[]) : [])
      .filter((s) => typeof s?.date === "string")
      .map((s) => [s.date as string, Array.isArray(s.ranges) ? s.ranges : []]),
  );
  const out: EngineRange[] = [];
  const DAY = 86_400_000;
  let known = weekly;
  for (let t = window.start - DAY; t <= window.end + DAY; t += DAY) {
    const local = new Date(t + zoneOffset(zone, t));
    const dayUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
    // The offset at local midnight itself (it can differ from midday on a day the clocks change).
    const midnight = dayUtc - zoneOffset(zone, dayUtc - zoneOffset(zone, dayUtc));
    const weekday = (local.getUTCDay() + 6) % 7;
    // A special day (a holiday, a closure) replaces the weekly hours on its date.
    const own = special.get(new Date(dayUtc).toISOString().slice(0, 10));
    if (own && midnight < window.end && midnight + DAY > window.start) known = true;
    const ranges = own ?? h[String(weekday)] ?? h[KEYS[weekday]!];
    if (!Array.isArray(ranges)) continue;
    for (const r of ranges) {
      const m = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(Array.isArray(r) ? r.join("-") : typeof r === "string" ? r : "");
      if (!m) continue;
      const start = midnight + (+m[1]! * 60 + +m[2]!) * 60_000;
      let end = midnight + (+m[3]! * 60 + +m[4]!) * 60_000;
      if (end <= start) end += DAY;
      out.push({ start, end });
    }
  }
  return known ? out : undefined;
}

async function loadPlaces(
  tx: Tx,
  ids: string[],
  window: EngineRange,
  starts: Map<string, { lat: number; lng: number }>,
): Promise<EnginePlace[]> {
  if (ids.length === 0) return [];
  const placeRows = await tx<{
    id: string; name: string; category: string; subcategory: string | null; priceMinor: number | null;
    hours: unknown; groupCapacity: number | null; ageLimit: number | null; bookingMethod: string | null;
    lat: number; lng: number; lastChecked: Date | null; lastVerified: Date | null; rating: number | null; takeCount: number | null;
    timeZone: string | null; tags: string[] | null; dietTags: string[] | null; areaId: string | null;
  }[]>`
    select p.id, p.area_id, p.name, p.category, p.subcategory, p.price_per_head_minor as price_minor, p.hours, p.group_capacity,
           p.age_limit, p.booking_method, extensions.st_y(p.location::extensions.geometry) as lat,
           extensions.st_x(p.location::extensions.geometry) as lng, coalesce(p.last_verified, p.last_seen) as last_checked, p.last_verified,
           s.tonightly_rating::float8 as rating,
           (select coalesce(sum(v::int), 0)::int from jsonb_each_text(coalesce(s.take_counts, '{}')) t(k, v)) as take_count,
           c.time_zone,
           (select array_agg(t.slug) from public.place_tags pt join public.tags t on t.id = pt.tag_id where pt.place_id = p.id) as tags,
           (select array_agg(t.slug) from public.place_tags pt join public.tags t on t.id = pt.tag_id
             where pt.place_id = p.id and t.tag_group = 'diet') as diet_tags
      from public.places p
      left join public.place_stats s on s.place_id = p.id
      left join public.cities c on c.id = p.city_id
     where p.id = any(${ids}::uuid[])`;
  const eventRows = await tx<{
    id: string; title: string; category: string; priceMinor: number | null; startsAt: Date; endsAt: Date | null;
    ageLimit: number | null; lat: number | null; lng: number | null; lastChecked: Date | null; subcategories: string[];
    areaId: string | null; ticketUrl: string | null; status: string;
  }[]>`
    select p.area_id, e.id, e.title, e.category, private.event_ticket_shown(e.id) as ticket_url, e.status, e.price_from_minor as price_minor, e.starts_at, e.ends_at,
           -- Decision 7: the stricter of the event's own limit and its venue's.
           greatest(e.age_limit, p.age_limit) as age_limit,
           coalesce(extensions.st_y(e.venue_location::extensions.geometry), extensions.st_y(p.location::extensions.geometry)) as lat,
           coalesce(extensions.st_x(e.venue_location::extensions.geometry), extensions.st_x(p.location::extensions.geometry)) as lng,
           e.last_checked, e.subcategories
      from public.events e left join public.places p on p.id = e.place_id
     where e.id = any(${ids}::uuid[])`;

  // A thing to do that is not live keeps no name here, so no summary can repeat it.
  const activityRows = await tx<{
    id: string; title: string; kind: string; priceMinor: number | null; groupMax: number | null; ageLimit: number | null;
    lat: number; lng: number; lastChecked: Date | null;
  }[]>`
    select a.id, case when private.activity_is_listed(a.id) then a.title else 'A thing to do' end as title,
           a.kind, a.price_min_minor as price_minor, a.group_max, greatest(a.age_limit, pl.age_limit) as age_limit,
           extensions.st_y(a.point::extensions.geometry) as lat, extensions.st_x(a.point::extensions.geometry) as lng, a.last_checked
      from public.activities a left join public.places pl on pl.id = a.place_id where a.id = any(${ids}::uuid[])`;

  const travel = (lat: number | null, lng: number | null): Record<string, number | undefined> => {
    const out: Record<string, number | undefined> = {};
    if (lat == null || lng == null) return out;
    for (const [id, from] of starts) out[id] = Math.round(estimateMinutes(from, { lat, lng }, new Date(window.start)));
    return out;
  };

  const places: EnginePlace[] = placeRows.map((p) => {
    const place: EnginePlace = {
      id: p.id,
      name: p.name,
      tags: [p.category, ...(p.subcategory ? [p.subcategory] : []), ...(p.tags ?? [])],
      bookability: BOOKABILITY[p.bookingMethod ?? ""] ?? "unknown",
      travelMinutes: travel(p.lat, p.lng),
    };
    if (p.areaId) place.areaId = p.areaId;
    if (p.priceMinor != null) place.pricePerHead = p.priceMinor / 100;
    const opening = openingAround(p.hours, p.timeZone ?? "Africa/Nairobi", window);
    if (opening) place.opening = opening;
    if (isPlaceStale(p.lastVerified ? new Date(p.lastVerified).toISOString() : null, new Date())) place.openingStale = true;
    if (p.groupCapacity != null) place.capacity = p.groupCapacity;
    if (p.ageLimit != null) place.adultsOnly = p.ageLimit >= 18;
    if (p.dietTags?.length) place.diets = Object.fromEntries(p.dietTags.map((t) => [t.replace(/-/g, "_"), true]));
    if (p.rating != null) place.quality = { rating: p.rating, count: p.takeCount ?? 0 };
    if (p.lastChecked) place.lastCheckedAt = ms(p.lastChecked);
    return place;
  });
  for (const a of activityRows) {
    // When it is open is not known here, so no hours: unknown, not closed.
    const place: EnginePlace = { id: a.id, name: a.title, tags: [a.kind], bookability: "unknown", travelMinutes: travel(a.lat, a.lng) };
    if (a.priceMinor != null) place.pricePerHead = a.priceMinor / 100;
    if (a.groupMax != null) place.capacity = a.groupMax;
    if (a.ageLimit != null) place.adultsOnly = a.ageLimit >= 18;
    if (a.lastChecked) place.lastCheckedAt = ms(a.lastChecked);
    places.push(place);
  }
  for (const e of eventRows) {
    // An event sets its own time: if it overlaps the Plan's window it counts as open for the whole
    // window (the night is built around it); if it does not overlap, it fails the hours check.
    const start = ms(e.startsAt);
    const end = e.endsAt ? ms(e.endsAt) : start + 4 * 3600_000;
    const overlaps = start < window.end && end > window.start;
    const place: EnginePlace = {
      id: e.id,
      name: e.title,
      tags: [e.category, ...e.subcategories],
      // "Easy to book" only for an event that is on and has a ticket link.
      bookability: e.ticketUrl && e.status === "scheduled" ? "instant" : "unknown",
      opening: [overlaps ? { start: Math.min(start, window.start), end: Math.max(end, window.end) } : { start, end }],
      travelMinutes: travel(e.lat, e.lng),
    };
    if (e.areaId) place.areaId = e.areaId;
    if (e.priceMinor != null) place.pricePerHead = e.priceMinor / 100;
    if (e.ageLimit != null) place.adultsOnly = e.ageLimit >= 18;
    if (e.lastChecked) place.lastCheckedAt = ms(e.lastChecked);
    places.push(place);
  }
  return places;
}

/**
 * Which of these places and events are closed in the window, by the hours we hold, and for how much of
 * it. One with no hours is left out: unknown is not closed. A fact about the place, so anyone may read it.
 */
export async function closedIn(tx: Tx, ids: string[], window: EngineRange): Promise<Map<string, Closed>> {
  const places = await loadPlaces(tx, ids, window, new Map());
  return new Map(places.flatMap((p) => {
    const closed = p.opening ? closedDuring(p.opening, window) : null;
    return closed ? [[p.id, closed] as const] : [];
  }));
}

/**
 * Flags the whole Plan can read. Facts about the place (hours, price, group size) are said as they
 * are; anything that comes from a person's own needs (diet, faith, allergy, age, "not tonight") is
 * (and budget caps) said only as its effect, so a small group cannot tell whose need it is (docs/product/04 step 4:
 * "The group only sees the effect"). Facts come first, so the order does not tell which need it is.
 * The pitcher's private warning says the same about other people, and names the pitcher's own limits to
 * them (huddle-engine, `addPitch`).
 */
export function flagsOf(
  failures: { kind: string; publicText: string }[],
  unknowns: { kind: string; publicText: string }[] = [],
): string[] {
  const said = (list: { kind: string; publicText: string }[], personal: string) => [
    ...list.filter((x) => !isPersonal(x.kind)).map((x) => x.publicText),
    ...(list.some((x) => isPersonal(x.kind)) ? [personal] : []),
  ];
  return [...new Set([...said(failures, "doesn't fit everyone's needs"), ...said(unknowns, "needs not confirmed for everyone")])];
}

/**
 * "Kilimani Rooftop won. 3 of 4 said yes and nobody said no." The engine's own line adds the
 * longest travel time, which in a small group tells everyone where someone starts, so it is said
 * only for groups of 4 or more, and only when everyone's start is known. It is always "our estimate".
 */
export function groupSummary(winner: Result["ranking"][number], inCount: number): string {
  const yes = winner.votes.love + winner.votes.yes;
  const nos = winner.votes.no;
  const travel = inCount >= 4 && winner.travel.known && Number.isFinite(winner.travel.longest)
    ? `, and everyone can get there in about ${Math.max(5, Math.ceil(winner.travel.longest / 5) * 5)} minutes, our estimate`
    : "";
  return `${winner.name} won. ${yes} of ${inCount} said yes${nos === 0 ? ", nobody said no" : `, ${nos} said no`}${travel}.`;
}

/**
 * The "nothing fits" line, built from the blocking limits' kinds. Facts about places (hours, group
 * size) are named; anything from a person's own needs is "everyone's needs", like the flags.
 */
export function groupHelp(result: Result): string {
  if (result.status === "no_pitches") return "Nobody pitched a place yet. Pitch one, or ask Tilly for ideas.";
  if (result.status === "all_vetoed") return "Every place got too many Passes. Pitch other places and vote again.";
  const words: string[] = [];
  const kinds = new Set(result.blockers ?? []);
  if ([...kinds].some(isPersonal)) words.push("everyone's needs");
  if (kinds.has("hours")) words.push("the opening hours");
  if (kinds.has("capacity")) words.push("the group size");
  const why = words.length ? ` (${words.join(" and ")})` : "";
  return `Nothing pitched works for everyone${why}. Pitch other places, or change the time or the area.`;
}

/** The group-level copy of the engine's result: no member IDs, no per-member scores. */
export function publicResult(result: Result, targetToPitch: Map<string, string>) {
  // Only what comes from the place and the vote counts. The engine's member-based numbers (mean and
  // lowest member score, travel times, travel fairness, the total) are left out: in a small group
  // they give away another member's start point or budget.
  const scores = result.ranking.map((s, i) => ({
    pitchId: targetToPitch.get(s.placeId)!,
    rank: i + 1,
    eligible: s.eligible,
    vetoed: s.vetoed,
    canWin: s.canWin,
    parts: {
      quality: s.parts.quality,
      freshness: s.parts.freshness,
      bookability: s.parts.bookability,
    },
    // The brand's words, the same as totals and votes: In = yes, Maybe = fine, Pass = no.
    votes: { love: s.votes.love, in: s.votes.yes, maybe: s.votes.fine, pass: s.votes.no, none: s.votes.none },
    flags: flagsOf(s.failures, s.unknowns),
  })).filter((s) => s.pitchId);
  const winner = result.winner ? targetToPitch.get(result.winner.placeId) ?? null : null;
  const runnerUps = result.ranking
    .filter((s) => s.canWin && s.placeId !== result.winner?.placeId)
    .slice(0, 2)
    .map((s) => targetToPitch.get(s.placeId))
    .filter((x): x is string => !!x);
  return {
    status: result.status,
    winningPitchId: winner,
    runnerUpIds: runnerUps,
    reasons: result.reasons,
    summary: result.winner ? groupSummary(result.winner, result.inMemberIds.length) : null,
    help: result.status === "no_eligible" || result.status === "all_vetoed" || result.status === "no_pitches" ? groupHelp(result) : null,
    inCount: result.inMemberIds.length,
    tieBreak: result.tie?.decidedBy ?? null,
    tieMessage: result.tie?.message ?? null,
    tiePitchIds: result.tie ? result.tie.placeIds.map((t) => targetToPitch.get(t)).filter((x): x is string => !!x) : [],
    needsOrganiserConfirm: result.needsOrganiserConfirm,
    scores,
  };
}

export { DEFAULT_CONFIG };
