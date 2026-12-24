import type { Tx } from "../db";
// "../producers" is the sibling file src/producers.ts (the B24 schedule), not this folder.
import type { ProducerEnv } from "../producers";
import { isDrinksOffer } from "../nightlife";
import { queueNotification } from "../service";
import { addDays, DEFAULT_TZ, localParts, zoned } from "../time";
import { loadSwitches, type PersonSwitches } from "./people";
import { optOutReason, pickSavedPlaceAlerts, takenKey, type SavedPlaceCandidate } from "./rules";

const H = 3_600_000;

export interface SavedPlaceResult {
  queued: number;
  skipped: Record<string, number>;
}

/** May be told about something with an age limit, as B25 decides it (the same rule as src/producers.ts). */
const ageOk = (limitExpr: string, todayParam: string) => `(
  ${limitExpr} = 0
  or (not (u.said_under_18 and ${limitExpr} >= 18)
      and (us.date_of_birth is null or us.date_of_birth + make_interval(years => ${limitExpr}) <= ${todayParam}::date)))`;

/**
 * Saved-place alerts (docs/product/03 Q5, plan/13 row AL): a place the person saved gets a new
 * event or a new offer. At most one alert per person per place per day: the dedupe key is
 * `saved_place:<place>:<local date>`, so a second event or an offer at the same place that day is
 * never queued. An event goes as `favourite_place_event`; an offer as `deal_alert`, which also needs
 * the marketing consent. The usual alert limits (1 a day, 5 a week, each type's own) and quiet
 * hours apply at send time.
 *
 * New means first seen (events) or created (offers) in the last 26 hours, so a late daily run
 * misses nothing; an item already alerted to the person is never picked again.
 */
export async function produceSavedPlaceAlerts(tx: Tx, env: ProducerEnv): Promise<SavedPlaceResult> {
  const tz = env.tz ?? DEFAULT_TZ;
  const result: SavedPlaceResult = { queued: 0, skipped: {} };
  const skip = (why: string) => {
    result.skipped[why] = (result.skipped[why] ?? 0) + 1;
  };
  const today = localParts(env.now, tz).date;
  const only = env.onlyUserId ?? null;
  const now = env.now.toISOString();
  const dayEnd = zoned(addDays(today, 1), "00:00", tz);

  // Saved places, plus places the person often visits (2 or more visits in 90 days, only with
  // personalisation on: the same rule as src/producers.ts). A place both saved and visited counts as saved.
  const events = await tx.unsafe<{ userId: string; placeId: string; itemId: string; startsAt: Date; via: string }[]>(
    `select distinct on (s.user_id, e.id) s.user_id, e.place_id, e.id as item_id, e.starts_at, s.via
       from (select user_id, place_id, 'saves' as via from public.saves where place_id is not null
             union
             select v.user_id, v.place_id, 'visits' as via from public.visits v
              where v.place_id is not null and v.visit_date >= ($1::date - 90)
                and coalesce((select c.granted from public.consents c where c.user_id = v.user_id and c.type = 'personalisation'
                               order by c.seq desc limit 1), false)
              group by v.user_id, v.place_id having count(*) >= 2) s
       join public.events e on e.place_id = s.place_id
       join public.places pl on pl.id = e.place_id and pl.listing_status = 'live'
       join public.users u on u.id = s.user_id and u.status = 'active' and u.deleted_at is null
       left join public.user_sensitive us on us.user_id = u.id
      where e.listing_status = 'live' and e.label = 'verified' and e.status = 'scheduled'
        and e.first_seen > $2::timestamptz - interval '26 hours' and e.first_seen <= $2::timestamptz
        and e.starts_at > $2::timestamptz
        and not private.area_hidden_at(private.event_area(e.id), e.starts_at)
        and ${ageOk("greatest(coalesce(e.age_limit, 0), coalesce(pl.age_limit, 0))", "$1")}
        and ($3::uuid is null or s.user_id = $3::uuid)
        and not exists (select 1 from public.notifications n where n.user_id = s.user_id
                         and n.type in ('favourite_place_event') and n.payload ->> 'eventId' = e.id::text)
      order by s.user_id, e.id, s.via`,
    [today, now, only],
  );

  const found = await tx.unsafe<{ userId: string; placeId: string; itemId: string; validTo: string | null; category: string; title: string; terms: string | null }[]>(
    `select s.user_id, d.place_id, d.id as item_id, d.valid_to::text as valid_to, pl.category, d.title, d.terms
       from public.saves s
       join public.deals d on d.place_id = s.place_id
       join public.places pl on pl.id = d.place_id and pl.listing_status = 'live'
       join public.users u on u.id = s.user_id and u.status = 'active' and u.deleted_at is null
       left join public.user_sensitive us on us.user_id = u.id
      where d.listing_status = 'live'
        and d.created_at > $2::timestamptz - interval '26 hours' and d.created_at <= $2::timestamptz
        and (d.valid_to is null or d.valid_to >= $1::date)
        and (d.valid_from is null or d.valid_from <= $1::date + 7)
        and not private.area_hidden_at(private.place_area(d.place_id), $2::timestamptz)
        and not private.area_hidden_at(private.place_area(d.place_id), $2::timestamptz + interval '24 hours')
        and ${ageOk("coalesce(pl.age_limit, 0)", "$1")}
        and ($3::uuid is null or s.user_id = $3::uuid)
        and not exists (select 1 from public.notifications n where n.user_id = s.user_id
                         and n.type = 'deal_alert' and n.payload ->> 'dealId' = d.id::text)`,
    [today, now, only],
  );
  // We never promote alcohol: an offer from a bar or on drinks is not sent, even for a saved place.
  const offers = found.filter((o) => !isDrinksOffer(o));

  const day = 24 * H;
  const candidates: SavedPlaceCandidate[] = [
    ...events.map((e) => ({
      userId: e.userId, placeId: e.placeId, kind: "event" as const, via: e.via, itemId: e.itemId, startsAt: new Date(e.startsAt),
      expiresAt: new Date(Math.min(new Date(e.startsAt).getTime(), env.now.getTime() + day)),
    })),
    ...offers.map((o) => ({
      userId: o.userId, placeId: o.placeId, kind: "offer" as const, via: "saves", itemId: o.itemId, startsAt: null,
      expiresAt: new Date(Math.min(o.validTo ? zoned(addDays(o.validTo, 1), "00:00", tz).getTime() : Infinity, env.now.getTime() + day)),
    })),
  ];
  if (candidates.length === 0) return result;

  // Today's keys already used by these people: the cap holds across runs and across both kinds.
  const users = [...new Set(candidates.map((c) => c.userId))];
  const used = await tx<{ userId: string; dedupeKey: string }[]>`
    select user_id, dedupe_key from public.notifications
     where user_id = any(${users}::uuid[]) and created_at >= ${zoned(today, "00:00", tz)} and created_at < ${dayEnd}
       and (dedupe_key like 'saved\\_place:%' or dedupe_key like 'dry:saved\\_place:%')`;
  const taken = new Set(used.map((u) => takenKey(u.userId, u.dedupeKey)));

  const [eventSwitches, offerSwitches] = await Promise.all([
    loadSwitches(tx, users, "favourite_place_event"),
    loadSwitches(tx, users, "deal_alert"),
  ]);

  for (const pick of pickSavedPlaceAlerts(candidates, today, taken)) {
    const isEvent = pick.kind === "event";
    // Settings shows one switch for saved-place alerts (events), so an offer obeys both its own
    // row and the event row: switching event alerts off stops offer alerts too.
    const reasonFor = (s: PersonSwitches | undefined) =>
      s
        ? optOutReason({
            notificationsGranted: s.notificationsGranted,
            notificationsWording: s.notificationsWording,
            alertWordings: env.cfg.alertWordings,
            all: s.all,
            own: s.own,
            marketingNeeded: !isEvent,
            marketingGranted: s.marketingGranted,
          })
        : "unknown person";
    const why = reasonFor(eventSwitches.get(pick.userId)) ?? (isEvent ? null : reasonFor(offerSwitches.get(pick.userId)));
    if (why) {
      skip(why);
      continue;
    }
    const id = await queueNotification(tx, {
      userId: pick.userId,
      type: isEvent ? "favourite_place_event" : "deal_alert",
      payload: isEvent
        ? { eventId: pick.itemId, placeId: pick.placeId, via: pick.via, expiresAt: pick.expiresAt.toISOString() }
        : { dealId: pick.itemId, placeId: pick.placeId, via: "saves", expiresAt: pick.expiresAt.toISOString() },
      dedupeKey: pick.dedupeKey,
    }, env.now);
    if (id) result.queued++;
    else skip("already today");
  }
  return result;
}
