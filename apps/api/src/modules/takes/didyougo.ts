/**
 * "Did you go?" after a Plan (plan/13 V12, the review nudge; docs/product/06 "How was it?").
 *
 * The app asks each member once, the morning after or later, whether they went. "Yes" opens the
 * Take composer for the place or event the Plan chose; "No" is saved as the night's answer
 * (`PUT /plans/:planId/night/went`, the night module). Rules:
 *
 * - Only a Plan you said "in" to, approved, decided (locked, booking, booked or happened), of kind
 *   `plan` (parties have their own flow), whose time started at least `ASK_AFTER_HOURS` ago and at
 *   most `ASK_WITHIN_DAYS` ago. The start is the confirmed booking slot, else the agreed time, else
 *   the proposed time, the same order the push nudge uses (services/notify produceReviewNudges).
 * - Asked once per person and Plan. Once the app has shown it (`POST .../seen`), it never comes
 *   back. It also stays away once the person answered "Did you go?", posted a Take from the Plan,
 *   or was sent the push "How was it?" for that Plan (that was the ask).
 * - One at a time: the most recent Plan first.
 *
 * "Shown" is kept as an in-app row in `notifications` (key `did_you_go:<plan>`, state `opened`, no
 * content), so it never reaches Activity, never counts towards push caps and goes with the account.
 */
import { isoReq } from "../../lib/db";
import { notFound } from "../../lib/errors";
import { takeHandler, type TakeHandlers } from "./binder";

/** Hours after the start before the app asks (the night is likely over). */
export const ASK_AFTER_HOURS = 3;
/** Days after the start after which the app stops asking. */
export const ASK_WITHIN_DAYS = 7;
const DECIDED = ["locked", "booking", "booked", "happened"];

export const didYouGoKey = (planId: string) => `did_you_go:${planId}`;

interface AskRow {
  planId: string;
  title: string | null;
  occasion: string | null;
  startedAt: Date;
  placeId: string | null;
  eventId: string | null;
  placeName: string | null;
  eventName: string | null;
}

export const takeDidYouGoHandlers: TakeHandlers = {
  getDidYouGo: takeHandler("getDidYouGo", async ({ deps, user }) => {
    const rows = await deps.db.service(user.userId, (tx) => tx<AskRow[]>`
      select p.id as plan_id, p.title, p.occasion, s.started_at,
             w.place_id, w.event_id, pl.name as place_name, ev.title as event_name
        from public.plans p
        join public.plan_members m on m.plan_id = p.id and m.user_id = ${user.userId} and m.join_approved and m.state = 'in'
        left join lateral (select bk.confirmed_slot from public.bookings bk
                            where bk.plan_id = p.id and bk.state in ('confirmed', 'completed') and bk.confirmed_slot is not null
                            order by bk.updated_at desc limit 1) b on true
        cross join lateral (select coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window)) as started_at) s
        left join lateral (select pi.place_id, pi.event_id from public.pitches pi
                            where pi.id = coalesce(p.decided_pitch_id,
                                    (select r.winning_pitch_id from public.plan_results r where r.plan_id = p.id order by r.created_at desc limit 1))) w on true
        left join public.places pl on pl.id = w.place_id
        left join public.events ev on ev.id = w.event_id
       where p.kind = 'plan' and p.status = any (${DECIDED}::text[])
         and s.started_at is not null
         and s.started_at <= now() - make_interval(hours => ${ASK_AFTER_HOURS})
         and s.started_at > now() - make_interval(days => ${ASK_WITHIN_DAYS})
         and not exists (select 1 from public.plan_night n where n.plan_id = p.id and n.user_id = ${user.userId} and n.went is not null)
         and not exists (select 1 from public.takes t where t.plan_id = p.id and t.author_id = ${user.userId})
         and not exists (select 1 from public.notifications x where x.user_id = ${user.userId}
                          and (x.dedupe_key = 'did_you_go:' || p.id::text
                               or (x.dedupe_key = 'review_nudge:' || p.id::text
                                   and (x.opened_at is not null or x.state in ('sent', 'delivered', 'opened', 'whatsapp_queued')))))
       order by s.started_at desc, p.id
       limit 1`);
    const r = rows[0];
    if (!r) return { ask: null };
    const target = r.placeId
      ? { kind: "place" as const, id: r.placeId, name: r.placeName ?? "the place" }
      : r.eventId
        ? { kind: "event" as const, id: r.eventId, name: r.eventName ?? "the event" }
        : null;
    return { ask: { planId: r.planId, title: r.title, occasion: r.occasion, startedAt: isoReq(r.startedAt), target } };
  }),

  seenDidYouGo: takeHandler("seenDidYouGo", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const [m] = await tx`select 1 from public.plan_members where plan_id = ${params.planId} and user_id = ${user.userId} and join_approved`;
      if (!m) throw notFound("No such Plan.");
      // A second call changes nothing: the key is unique per person.
      await tx`insert into public.notifications (user_id, type, payload, channel, state, opened_at, dedupe_key)
               values (${user.userId}, 'review_nudge', ${tx.json({ planId: params.planId, via: "in_app" })}, 'in_app', 'opened', now(),
                       ${didYouGoKey(params.planId)})
               on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing`;
    });
    return { ok: true as const };
  }),
};
