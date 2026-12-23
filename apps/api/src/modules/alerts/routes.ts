/**
 * pt28 (plan/17 T28, alerts only; DECISIONS #50): "Tell me if a table or ticket frees up".
 *
 * The person's own alerts: list, switch on, switch off. The table is API only; the database holds the
 * rules too (supabase/migrations/20261213150000_pt28_01_freed_alerts.sql): the place must take Plansy
 * bookings or the event be sold out, at most 3 on at a time under a per-person lock, and nothing but
 * "off" may change a row. The notification itself (`freed_up`) is queued by the database when a slot
 * frees up and sent by services/notify under the alert limits. Nothing is booked or held.
 */
import { FREED_ALERTS_MAX, type FreedAlert } from "@tonightly/contracts";
import { refuseAdultTarget } from "../../lib/age";
import { isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { requireMadeUp } from "../../lib/venue-guard";

interface Row {
  id: string;
  kind: "table" | "ticket";
  placeId: string | null;
  eventId: string | null;
  name: string | null;
  day: string | null;
  fromMin: number | null;
  toMin: number | null;
  partySize: number | null;
  expiresAt: Date;
  createdAt: Date;
}

/** How far ahead a table alert may look. */
const MAX_DAYS_AHEAD = 60;

const clock = (m: number | null) => (m === null ? null : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

const toAlert = (r: Row): FreedAlert => ({
  id: r.id,
  kind: r.kind,
  placeId: r.placeId,
  eventId: r.eventId,
  name: r.name ?? "",
  day: r.day,
  from: clock(r.fromMin),
  to: clock(r.toMin),
  partySize: r.partySize,
  expiresAt: isoReq(r.expiresAt),
  createdAt: isoReq(r.createdAt),
});

/**
 * The person's alerts that are on and not yet ended. One whose place or event was taken down is still
 * listed (it still counts toward the 3, so it must be switchable off) but without the listing's name.
 * The same for an 18+ one while the person says they are under 18.
 */
async function onAlerts(tx: Tx, userId: string, id?: string): Promise<Row[]> {
  return tx<Row[]>`
    select a.id, a.kind, a.place_id, a.event_id,
           case when (private.place_is_live(a.place_id) or private.event_is_live(a.event_id))
                 and not (greatest(pl.age_limit, ev.age_limit, vp.age_limit, 0) >= 18 and private.said_under_18(a.user_id)) then coalesce(pl.name, ev.title)
                else 'A listing that is no longer shown' end as name,
           a.day::text as day,
           a.from_min, a.to_min, a.party_size, a.expires_at, a.created_at
      from public.freed_alerts a
      left join public.places pl on pl.id = a.place_id
      left join public.events ev on ev.id = a.event_id
      left join public.places vp on vp.id = ev.place_id
     where a.user_id = ${userId} and a.off_at is null and a.expires_at > now()
       and (${id ?? null}::uuid is null or a.id = ${id ?? null}::uuid)
     order by a.created_at desc`;
}

/** The database's refusals (freed_alert_insert), in the person's words. */
function refusal(e: unknown): ApiError | null {
  const msg = (e as { message?: string } | null)?.message ?? "";
  if (msg.startsWith("freed_alert_limit")) return new ApiError(409, "conflict", `You can have ${FREED_ALERTS_MAX} alerts on at a time. Switch one off first.`);
  if (msg.startsWith("freed_alert_target")) return new ApiError(409, "conflict", "This alert isn't offered here any more.");
  if (msg.startsWith("freed_alert_past")) return bad("That time has passed. Pick a later one.");
  return null;
}

export const freedAlertHandlers: Handlers = {
  listFreedAlerts: handler("listFreedAlerts", async ({ deps, user }) => {
    const rows = await deps.db.service(user.userId, (tx) => onAlerts(tx, user.userId));
    return { alerts: rows.map(toAlert), max: FREED_ALERTS_MAX };
  }),

  createFreedAlert: handler("createFreedAlert", async ({ deps, user, body }) => {
    try {
      const row = await deps.db.service(user.userId, async (tx) => {
        let existing: { id: string; same: boolean } | undefined;
        if (body.kind === "table") {
          const [p] = await tx<{ live: boolean; takes: boolean; today: string }[]>`
            select pl.listing_status = 'live' as live, private.place_takes_plansy_bookings(pl.id) as takes,
                   (now() at time zone coalesce(c.time_zone, 'Africa/Nairobi'))::date::text as today
              from public.places pl left join public.cities c on c.id = pl.city_id where pl.id = ${body.placeId}`;
          if (!p || !p.live) throw notFound("That place isn't listed.");
          await refuseAdultTarget(tx, user.userId, { placeId: body.placeId });
          await requireMadeUp(deps, tx, body.placeId); // pt4: "Ask them if the table is free" sends people to the venue
          if (!p.takes) throw new ApiError(409, "conflict", "This place doesn't take Plansy bookings, so we can't tell when a table frees up.");
          const ahead = (Date.parse(body.day) - Date.parse(p.today)) / 86_400_000;
          if (ahead < 0) throw bad("That day has passed. Pick a later one.");
          if (ahead > MAX_DAYS_AHEAD) throw bad(`Pick a day in the next ${MAX_DAYS_AHEAD} days.`);
          const from = minutes(body.from);
          const to = minutes(body.to);
          [existing] = await tx<{ id: string; same: boolean }[]>`
            select id, (from_min = ${from} and to_min = ${to} and party_size = ${body.partySize}) as same
              from public.freed_alerts
             where user_id = ${user.userId} and kind = 'table' and place_id = ${body.placeId} and day = ${body.day}::date and off_at is null
             for update`;
          const still = existing?.same ? (await onAlerts(tx, user.userId, existing.id))[0] : undefined;
          if (still) return still;
          // A new window for the same place and day (or one that has ended) takes the old one's place.
          if (existing) await tx`update public.freed_alerts set off_at = now() where id = ${existing.id}`;
          const [r] = await tx<{ id: string }[]>`
            insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
            values (${user.userId}, 'table', ${body.placeId}, ${body.day}::date, ${from}, ${to}, ${body.partySize}, now())
            returning id`;
          return (await onAlerts(tx, user.userId, r!.id))[0]!;
        }
        const [ev] = await tx<{ live: boolean }[]>`
          select e.listing_status = 'live' and (e.place_id is null or private.place_is_live(e.place_id)) as live
            from public.events e where e.id = ${body.eventId}`;
        if (!ev || !ev.live) throw notFound("That event isn't listed.");
        await refuseAdultTarget(tx, user.userId, { eventId: body.eventId });
        await requireMadeUp(deps, tx, body.eventId); // pt4
        [existing] = await tx<{ id: string; same: boolean }[]>`
          select id, true as same from public.freed_alerts
           where user_id = ${user.userId} and kind = 'ticket' and event_id = ${body.eventId} and off_at is null
           for update`;
        const still = existing ? (await onAlerts(tx, user.userId, existing.id))[0] : undefined;
        if (still) return still;
        if (existing) await tx`update public.freed_alerts set off_at = now() where id = ${existing.id}`;
        const [r] = await tx<{ id: string }[]>`
          insert into public.freed_alerts (user_id, kind, event_id, expires_at)
          values (${user.userId}, 'ticket', ${body.eventId}, now())
          returning id`;
        return (await onAlerts(tx, user.userId, r!.id))[0]!;
      });
      return { alert: toAlert(row) };
    } catch (e) {
      // Two taps at once: the other one made the same alert, so give that one back.
      if ((e as { code?: string } | null)?.code === "23505") {
        const rows = await deps.db.service(user.userId, (tx) => onAlerts(tx, user.userId));
        const same = rows.find((a) => (body.kind === "table" ? a.placeId === body.placeId && a.day === body.day : a.eventId === body.eventId));
        if (same) return { alert: toAlert(same) };
      }
      throw refusal(e) ?? e;
    }
  }),

  turnOffFreedAlert: handler("turnOffFreedAlert", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const [a] = await tx<{ off: boolean }[]>`
        select off_at is not null as off from public.freed_alerts where id = ${params.alertId} and user_id = ${user.userId} for update`;
      if (!a) throw notFound("No such alert.");
      if (!a.off) await tx`update public.freed_alerts set off_at = now() where id = ${params.alertId}`;
    });
    return { ok: true as const };
  }),
};
