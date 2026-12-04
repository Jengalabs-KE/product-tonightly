import { ALL_TYPES } from "./catalogue";
import type { NotifyConfig } from "./config";
import type { Tx } from "./db";
import { queueNotification } from "./service";
import { addDays, DEFAULT_TZ, isoWeek, localParts, parseHhmm, zoned } from "./time";

/**
 * The schedule: everything services/notify starts by itself. Each producer only queues rows (with a
 * dedupe key, so running it twice is harmless); the policy decides later whether and how each one
 * goes out, and logs why not. Every query takes `now` from the caller, so the dry run can play a
 * whole week.
 *
 * Plan nudges at 50% and 85% of the time to the deadline are queued by B09's timers (apps/api);
 * this service delivers them.
 */

export interface Idea {
  kind: "place" | "event";
  id: string;
  title: string;
}

/** Three ideas for a person for the coming weekend, already filtered by their hard limits. */
export interface IdeasSource {
  forUser(tx: Tx, userId: string, at: Date): Promise<Idea[]>;
}

export interface ProducerEnv {
  now: Date;
  cfg: NotifyConfig;
  /** The city clock the daily producers run on (Nairobi at launch). */
  tz?: string;
  /** Only this person (the dry run). */
  onlyUserId?: string | null;
  ideas?: IdeasSource;
}

const H = 3_600_000;
const M = 60_000;
const tzOf = (e: ProducerEnv) => e.tz ?? DEFAULT_TZ;
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** A planned moment `minutes` after local midnight of `date`. */
const at = (date: string, time: string, tz: string) => zoned(date, time, tz);

// Reminders: a plan gets the day-before one (made ahead) or "leave now"; a party the day before and 3 hours before

interface PlanStart {
  id: string;
  kind: "plan" | "party";
  start: Date;
  tz: string;
}

export async function produceReminders(tx: Tx, env: ProducerEnv): Promise<number> {
  const { now, cfg } = env;
  const s = cfg.schedule;
  const plans = await tx<PlanStart[]>`
    select p.id, p.kind, coalesce(ct.time_zone, ${DEFAULT_TZ}) as tz,
           coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window)) as start
      from public.plans p
      left join public.cities ct on ct.id = p.city_id
      left join lateral (select bk.confirmed_slot from public.bookings bk
                          where bk.plan_id = p.id and bk.state in ('confirmed', 'completed') and bk.confirmed_slot is not null
                          order by bk.updated_at desc limit 1) b on true
     -- Plans remind once decided; parties do not vote, so they remind while they are on.
     where ((p.kind = 'plan' and p.status in ('locked', 'booking', 'booked'))
            or (p.kind = 'party' and p.status in ('gathering', 'voting', 'locked', 'booking', 'booked')))
       and coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window)) between ${now} and ${new Date(now.getTime() + 40 * H)}
       and (${env.onlyUserId ?? null}::uuid is null
            or exists (select 1 from public.plan_members m where m.plan_id = p.id and m.user_id = ${env.onlyUserId ?? null}::uuid)
            or exists (select 1 from public.party_rsvps r where r.plan_id = p.id and r.user_id = ${env.onlyUserId ?? null}::uuid))`;
  let queued = 0;
  for (const p of plans) {
    const t = now.getTime();
    const start = p.start.getTime();
    const type = p.kind === "party" ? "party_reminder" : "plan_reminder";
    const due: { when: "day_before" | "soon" | "leave_now"; expiresAt: Date; maybeToo: boolean }[] = [];

    const dayBefore = at(addDays(localParts(p.start, p.tz).date, -1), s.dayBeforeAt, p.tz).getTime();
    if (t >= dayBefore && t < dayBefore + 3 * H && start - t > 12 * H) due.push({ when: "day_before", expiresAt: new Date(dayBefore + 4 * H), maybeToo: true });

    // Parties get two reminders (docs/product/09): the day before and 3 hours before.
    const soon = start - s.partyBeforeH * H;
    if (p.kind === "party" && t >= soon && t < soon + 45 * M && t < start) due.push({ when: "soon", expiresAt: new Date(start), maybeToo: false });

    // A plan gets one reminder (plan/12 1.7): the day before for a plan made ahead, else "leave now"
    // (queued below only for a person who got no day-before reminder for this start time).
    const leave = start - s.leaveNowMin * M;
    if (p.kind === "plan" && t >= leave && t < leave + 20 * M && t < start) due.push({ when: "leave_now", expiresAt: new Date(start), maybeToo: false });

    if (!due.length) continue;
    const people = await tx<{ userId: string; state: string }[]>`
      select m.user_id, m.state from public.plan_members m
       where m.plan_id = ${p.id} and m.join_approved and m.state in ('in', 'maybe')
      union
      select r.user_id, 'in' from public.party_rsvps r where r.plan_id = ${p.id} and r.accepted and r.answer = 'going'`;
    for (const d of due) {
      for (const person of people) {
        if (env.onlyUserId && person.userId !== env.onlyUserId) continue;
        if (person.state === "maybe" && !d.maybeToo) continue;
        if (d.when === "leave_now") {
          // (A dry run keeps its own copy of the key under a "dry:" prefix, see queueNotification.)
          const dayBeforeKey = `${type}:day_before:${p.id}:${p.start.toISOString()}`;
          const [had] = await tx<{ n: number }[]>`
            select count(*)::int as n from public.notifications
             where user_id = ${person.userId} and dedupe_key in (${dayBeforeKey}, ${`dry:${dayBeforeKey}`})
               and state not in ('suppressed', 'failed')`;
          if (had && had.n > 0) continue;
        }
        const id = await queueNotification(tx, {
          userId: person.userId,
          type,
          payload: { planId: p.id, when: d.when, start: p.start.toISOString(), expiresAt: d.expiresAt.toISOString() },
          dedupeKey: `${type}:${d.when}:${p.id}:${p.start.toISOString()}`,
        }, now);
        if (id) queued++;
      }
    }
  }
  return queued + (await produceCheckins(tx, env));
}

// K20: "We're here" at the table time -----------------------------------------------------------------

/** The check-in is queued from the table time to this long after it (the run is every 5 minutes). */
export const CHECKIN_WINDOW_MIN = 30;
/** The message is of no use this long after the table time (the catalogue's own limit is 90). */
export const CHECKIN_USEFUL_MIN = 60;

/**
 * K20 (plan/12 1.6): at the table time each person who is in gets one "We're here" reminder. It is
 * outside the per-plan cap (the person needs it). Only "in": a person who is out, maybe or still
 * invited gets none, and nobody gets it twice (the dedupe key names the plan and the table time, so
 * a Plan that moves to a new time is asked again for the new time). Parties have their own reminders.
 */
export async function produceCheckins(tx: Tx, env: ProducerEnv): Promise<number> {
  const { now } = env;
  const plans = await tx<{ id: string; start: Date }[]>`
    select p.id, coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window)) as start
      from public.plans p
      left join lateral (select bk.confirmed_slot from public.bookings bk
                          where bk.plan_id = p.id and bk.state in ('confirmed', 'completed') and bk.confirmed_slot is not null
                          order by bk.updated_at desc limit 1) b on true
     where p.kind = 'plan' and p.status in ('locked', 'booking', 'booked')
       and coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window))
           between ${new Date(now.getTime() - CHECKIN_WINDOW_MIN * M)} and ${now}`;
  let queued = 0;
  for (const p of plans) {
    const people = await tx<{ userId: string }[]>`
      select m.user_id from public.plan_members m
       where m.plan_id = ${p.id} and m.join_approved and m.state = 'in'
         and (${env.onlyUserId ?? null}::uuid is null or m.user_id = ${env.onlyUserId ?? null}::uuid)`;
    for (const person of people) {
      const id = await queueNotification(tx, {
        userId: person.userId,
        type: "plan_checkin",
        payload: { planId: p.id, start: p.start.toISOString(), expiresAt: new Date(p.start.getTime() + CHECKIN_USEFUL_MIN * M).toISOString() },
        dedupeKey: `plan_checkin:${p.id}:${p.start.toISOString()}`,
      }, now);
      if (id) queued++;
    }
  }
  return queued;
}

// Morning after: "How was it?" ------------------------------------------------------------------

export async function produceReviewNudges(tx: Tx, env: ProducerEnv): Promise<number> {
  const tz = tzOf(env);
  const today = localParts(env.now, tz).date;
  const from = at(addDays(today, -1), "00:00", tz);
  const to = at(today, "00:00", tz);
  const rows = await tx<{ userId: string; planId: string }[]>`
    select m.user_id, p.id as plan_id
      from public.plans p
      join public.plan_members m on m.plan_id = p.id and m.join_approved and m.state = 'in'
      left join lateral (select bk.confirmed_slot from public.bookings bk
                          where bk.plan_id = p.id and bk.state in ('confirmed', 'completed') and bk.confirmed_slot is not null
                          order by bk.updated_at desc limit 1) b on true
     where p.kind = 'plan' and p.status in ('locked', 'booking', 'booked', 'happened')
       and coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window)) >= ${from}
       and coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window)) < ${to}
       and (${env.onlyUserId ?? null}::uuid is null or m.user_id = ${env.onlyUserId ?? null}::uuid)
       and not exists (select 1 from public.plan_night n where n.plan_id = p.id and n.user_id = m.user_id and n.went is not null)
       and not exists (select 1 from public.notifications x where x.user_id = m.user_id and x.dedupe_key = 'did_you_go:' || p.id::text)
       and not exists (select 1 from public.takes t where t.plan_id = p.id and t.author_id = m.user_id)`;
  const expiresAt = at(today, "21:00", tz).toISOString();
  let n = 0;
  for (const r of rows) {
    if (await queueNotification(tx, { userId: r.userId, type: "review_nudge", payload: { planId: r.planId, expiresAt }, dedupeKey: `review_nudge:${r.planId}` }, env.now)) n++;
  }
  return n;
}

// Thursday weekend ideas (docs/product/03 Q8, 18) -------------------------------------------------

/** Ideas from B25's "This weekend" feed for the person, with their hard limits applied. */
export const rankingIdeas: IdeasSource = {
  async forUser(tx, userId, when) {
    const rows = await tx.savepoint((sp) => sp<{ kind: string; id: string; display: Record<string, unknown>; flags: string[] | null }[]>`
      select kind, id, display, flags from ranking.feed(${userId}::uuid, 'this_weekend', ${sp.json({ at: when.toISOString(), limit: 20 } as never)}::jsonb)
       order by score desc limit 20`);
    const out: Idea[] = [];
    for (const r of rows) {
      if (r.kind !== "place" && r.kind !== "event") continue;
      if ((r.flags ?? []).includes("sold_out")) continue;
      const title = typeof r.display.name === "string" ? r.display.name : typeof r.display.title === "string" ? r.display.title : null;
      if (!title) continue;
      out.push({ kind: r.kind, id: r.id, title });
      if (out.length === 3) break;
    }
    return out;
  },
};

export async function produceThursdayIdeas(tx: Tx, env: ProducerEnv): Promise<number> {
  const tz = tzOf(env);
  const local = localParts(env.now, tz);
  if (local.weekday !== 3) return 0; // Thursday
  const ideas = env.ideas ?? rankingIdeas;
  const since = new Date(env.now.getTime() - env.cfg.schedule.activeCrewDays * 24 * H);
  const saturday = addDays(local.date, 2);
  // Each person's most active Crew that they have not muted, if they have nothing on Saturday yet.
  const rows = await tx<{ userId: string; crewId: string }[]>`
    select distinct on (cm.user_id) cm.user_id, c.id as crew_id
      from public.crews c
      join public.crew_members cm on cm.crew_id = c.id
      join public.users u on u.id = cm.user_id and u.status = 'active' and u.deleted_at is null and u.kind = 'member'
      left join lateral (select max(p.created_at) as last_plan from public.plans p where p.crew_id = c.id) lp on true
     where c.deleted_at is null
       and (select count(*) from public.crew_members x where x.crew_id = c.id) >= 2
       and (lp.last_plan >= ${since} or c.created_at >= ${since})
       and not exists (select 1 from public.notification_prefs np where np.user_id = cm.user_id
                        and np.type in (${ALL_TYPES}, 'thursday_plan') and c.id = any(np.muted_crews))
       and not exists (select 1 from public.plan_members pm join public.plans p2 on p2.id = pm.plan_id
                        where pm.user_id = cm.user_id and pm.join_approved and pm.state in ('in', 'maybe')
                          and p2.plan_date = ${saturday}::date and p2.status not in ('cancelled', 'expired'))
       and not exists (select 1 from public.party_rsvps rv join public.plans p3 on p3.id = rv.plan_id
                        where rv.user_id = cm.user_id and rv.accepted and rv.answer = 'going'
                          and p3.plan_date = ${saturday}::date and p3.status not in ('cancelled', 'expired'))
       and (${env.onlyUserId ?? null}::uuid is null or cm.user_id = ${env.onlyUserId ?? null}::uuid)
     order by cm.user_id, lp.last_plan desc nulls last, c.created_at desc`;
  const noon = at(saturday, "12:00", tz);
  const expiresAt = at(addDays(local.date, 1), "21:00", tz).toISOString();
  const week = isoWeek(env.now, tz);
  let n = 0;
  for (const r of rows) {
    let picks: Idea[] = [];
    try {
      picks = await ideas.forUser(tx, r.userId, noon);
    } catch {
      picks = [];
    }
    if (picks.length === 0) continue;
    const id = await queueNotification(tx, {
      userId: r.userId,
      type: "thursday_plan",
      payload: { crewId: r.crewId, ideas: picks.map((p) => ({ kind: p.kind, id: p.id, title: p.title.slice(0, 60) })), expiresAt },
      dedupeKey: `thursday_plan:${week}`,
    }, env.now);
    if (id) n++;
  }
  return n;
}

// Alerts: favourite places, new near you, opening tomorrow (docs/product/18) ------------------------

/**
 * Old enough for an age limit, as B25 decides it: a stated date of birth decides; without one, the
 * 18+ answer covers limits up to 18 and nothing above; unknown age gets nothing with a limit.
 */
const ageOk = (limitExpr: string, todayParam: string) => `(
  ${limitExpr} = 0
  or (us.date_of_birth is not null and us.date_of_birth + make_interval(years => ${limitExpr}) <= ${todayParam}::date)
  or (us.date_of_birth is null and u.declared_18_plus and ${limitExpr} <= 18))`;

export async function produceFavouritePlaceEvents(tx: Tx, env: ProducerEnv): Promise<number> {
  const tz = tzOf(env);
  const today = localParts(env.now, tz).date;
  const rows = await tx.unsafe<{ userId: string; eventId: string; placeId: string; startsAt: Date; via: string }[]>(
    `select distinct on (s.user_id) s.user_id, e.id as event_id, e.place_id, e.starts_at, s.via
       from (select user_id, place_id, 'saves' as via from public.saves where place_id is not null
             union
             -- "Often visited" is learned from behaviour, so only with personalisation on (C-PER).
             select v.user_id, v.place_id, 'visits' as via from public.visits v
              where v.place_id is not null and v.visit_date >= ($1::date - 90)
                and coalesce((select c.granted from public.consents c where c.user_id = v.user_id and c.type = 'personalisation'
                               order by c.at desc, c.created_at desc limit 1), false)
              group by v.user_id, v.place_id having count(*) >= 2) s
       join public.events e on e.place_id = s.place_id
       join public.users u on u.id = s.user_id and u.status = 'active' and u.deleted_at is null
       left join public.places pl on pl.id = e.place_id
       left join public.user_sensitive us on us.user_id = u.id
      where e.listing_status = 'live' and e.label = 'verified' and e.status = 'scheduled'
        -- 26 hours, so a late run misses nothing; the dedupe key stops repeats.
        and e.first_seen > $2::timestamptz - interval '26 hours' and e.first_seen <= $2::timestamptz
        and e.starts_at > $2::timestamptz
        and ${ageOk("greatest(coalesce(e.age_limit, 0), coalesce(pl.age_limit, 0))", "$1")}
        and ($3::uuid is null or s.user_id = $3::uuid)
        -- One already queued must not win the pick again (its key would drop the newer one).
        and not exists (select 1 from public.notifications n where n.user_id = s.user_id
                         and n.dedupe_key in ('favourite_place_event:' || e.id::text, 'dry:favourite_place_event:' || e.id::text))
      order by s.user_id, e.starts_at, s.via`,
    [today, env.now.toISOString(), env.onlyUserId ?? null],
  );
  let n = 0;
  for (const r of rows) {
    const id = await queueNotification(tx, {
      userId: r.userId,
      type: "favourite_place_event",
      // `via: visits` keeps the place's name off the lock screen: it comes from where they have been.
      payload: { eventId: r.eventId, placeId: r.placeId, via: r.via, expiresAt: new Date(Math.min(new Date(r.startsAt).getTime(), env.now.getTime() + 24 * H)).toISOString() },
      dedupeKey: `favourite_place_event:${r.eventId}`,
    }, env.now);
    if (id) n++;
  }
  return n;
}

export async function produceOpeningSoon(tx: Tx, env: ProducerEnv): Promise<number> {
  const tz = tzOf(env);
  const today = localParts(env.now, tz).date;
  const tomorrow = addDays(today, 1);
  const rows = await tx.unsafe<{ userId: string; placeId: string }[]>(
    `select s.user_id, pl.id as place_id
       from public.saves s
       join public.places pl on pl.id = s.place_id
       join public.users u on u.id = s.user_id and u.status = 'active' and u.deleted_at is null
       left join public.user_sensitive us on us.user_id = u.id
      where pl.opens_on = $2::date and pl.listing_status = 'live' and pl.status in ('opening_soon', 'open')
        and ${ageOk("coalesce(pl.age_limit, 0)", "$1")}
        and ($3::uuid is null or s.user_id = $3::uuid)`,
    [today, tomorrow, env.onlyUserId ?? null],
  );
  const expiresAt = at(today, "21:00", tz).toISOString();
  let n = 0;
  for (const r of rows) {
    if (await queueNotification(tx, { userId: r.userId, type: "opening_soon", payload: { placeId: r.placeId, expiresAt }, dedupeKey: `opening_soon:${r.placeId}` }, env.now)) n++;
  }
  return n;
}

/**
 * "A new rooftop opened near you": a place new in the last week, in one of the person's areas
 * (home area or usual start areas), that B25's "New this week" feed returns for them (so their
 * hard limits and taste apply) with a taste part above the threshold. Only with personalisation on.
 */
export async function produceNewNearYou(tx: Tx, env: ProducerEnv): Promise<number> {
  const s = env.cfg.schedule;
  const since = new Date(env.now.getTime() - s.newNearYouDays * 24 * H);
  // Only people with at least one new place in their areas are worth a feed call.
  const people = await tx<{ userId: string; areaIds: string[] }[]>`
    select u.id as user_id,
           array_remove(array_cat(array[up.home_area_id], coalesce(us.usual_start_areas, '{}')), null) as area_ids
      from public.users u
      join public.taste_profiles tp on tp.user_id = u.id and tp.personalisation
      left join public.user_profiles up on up.user_id = u.id
      left join public.user_sensitive us on us.user_id = u.id
     where u.status = 'active' and u.deleted_at is null and u.kind = 'member'
       and coalesce((select c.granted from public.consents c where c.user_id = u.id and c.type = 'personalisation'
                      order by c.at desc, c.created_at desc limit 1), false)
       and exists (select 1 from public.places pl
                    where pl.listing_status = 'live' and pl.first_seen > ${since} and pl.first_seen <= ${env.now}
                      and pl.area_id = any(array_remove(array_cat(array[up.home_area_id], coalesce(us.usual_start_areas, '{}')), null)))
       and (${env.onlyUserId ?? null}::uuid is null or u.id = ${env.onlyUserId ?? null}::uuid)`;
  let n = 0;
  for (const p of people) {
    let items: { id: string; taste: number | null; score: number }[] = [];
    try {
      items = await tx.savepoint((sp) => sp<{ id: string; taste: number | null; score: number }[]>`
        select f.id, (f.parts ->> 'taste')::real as taste, f.score
          from ranking.feed(${p.userId}::uuid, 'new_this_week', ${sp.json({ at: env.now.toISOString(), limit: 50 } as never)}::jsonb) f
          join public.places pl on pl.id = f.id
         where f.kind = 'place' and pl.area_id = any(${p.areaIds}::uuid[]) and pl.first_seen > ${since}
           and not exists (select 1 from public.notifications n where n.user_id = ${p.userId}::uuid
                            and n.dedupe_key in ('new_near_you:' || f.id::text, 'dry:new_near_you:' || f.id::text))
         order by f.score desc limit 10`);
    } catch {
      items = [];
    }
    const pick = items.find((i) => (i.taste ?? i.score) >= s.tasteMin);
    if (!pick) continue;
    const id = await queueNotification(tx, {
      userId: p.userId,
      type: "new_near_you",
      payload: { placeId: pick.id, expiresAt: new Date(env.now.getTime() + 48 * H).toISOString() },
      dedupeKey: `new_near_you:${pick.id}`,
    }, env.now);
    if (id) n++;
  }
  return n;
}

/** The daily alert run. */
export async function produceAlerts(tx: Tx, env: ProducerEnv): Promise<Record<string, number>> {
  return {
    favourite_place_event: await produceFavouritePlaceEvents(tx, env),
    opening_soon: await produceOpeningSoon(tx, env),
    new_near_you: await produceNewNearYou(tx, env),
  };
}

/** When each daily producer runs (local time), for the dry run. */
export function dailyAt(cfg: NotifyConfig): { review: number; alerts: number; thursday: number } {
  return { review: parseHhmm(cfg.schedule.reviewNudgeAt), alerts: parseHhmm(cfg.schedule.alertsAt), thursday: parseHhmm(cfg.schedule.thursdayAt) };
}
export { hhmm };
