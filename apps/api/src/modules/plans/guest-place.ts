/**
 * Joining a plan takes over the joiner's own guest place on it, so nobody is counted twice or votes twice.
 *
 * Someone who said they were coming from the plan link before they signed in has a `plan_guests` row, and
 * their browser holds its token. The token is the only proof that the place is theirs: the web site's own
 * server sends the tokens this browser holds in `x-guest-tokens`, and a place moves only when one of them
 * is that place's token on this very plan. A name, a phone number or a guest's id proves nothing and is
 * never looked at. No token: the join adds a member and touches no guest.
 *
 * The token proves which browser, not which person: a browser can be shared, and a guest has no sign-out. So the
 * caller moves a place only when the request says the person confirmed it is theirs (`guestPlace: "mine"`).
 *
 * A name the organiser added never moves (plan/12 1.4): only they take it off, and they can undo who joined
 * with it. The person is on the plan as themself, the name stays as it was, and the organiser is told.
 */
import type { Tx } from "../../lib/db";
import { sha256 } from "../../lib/crypto";
import { queueNotification } from "../whatsapp/notify-lib";

export const GUEST_TOKENS_HEADER = "x-guest-tokens";
/** More than a browser holds in practice; the rest is not read. */
const MAX_TOKENS = 30;
const TOKEN = /^gst_[A-Za-z0-9_-]{20,64}$/;

export interface GuestPlace {
  id: string;
  firstName: string;
  /** A name the organiser added: it is theirs, and never moves. */
  addedByOrganiser: boolean;
  state: "invited" | "in" | "out";
  /** When they said so: on an "I decide" plan an answer from before a change is an old one. */
  answeredAt: Date;
  /** Where the token stood in the header (0 first), so the site can forget that cookie. */
  sentAt: number;
}

/** The joiner's own guest place on this plan, locked, or null. The caller holds the plan row. */
export async function ownGuestPlace(tx: Tx, planId: string, header: string | undefined): Promise<GuestPlace | null> {
  const tokens = (header ?? "").split(",", MAX_TOKENS).map((t) => t.trim());
  const hashes = tokens.map((t) => (TOKEN.test(t) ? sha256(t) : ""));
  if (!hashes.some(Boolean)) return null;
  // One person has one place. A light guest from before the link was reset is refused, as on the guest page;
  // so is a guest the organiser has not let in: joining must not get past that. A place they made themselves
  // comes before a name the organiser added.
  const [g] = await tx<{ id: string; firstName: string; state: GuestPlace["state"]; answeredAt: Date; tokenHash: string; addedByOrganiser: boolean }[]>`
    select g.id, g.first_name, g.kind = 'named' as added_by_organiser, g.state, coalesce(g.answered_at, g.created_at) as answered_at, g.token_hash from public.plan_guests g join public.plans p on p.id = g.plan_id
     where g.plan_id = ${planId} and g.token_hash = any(${hashes.filter(Boolean)}::text[]) and g.join_approved
       and (g.kind = 'named' or p.link_reset_at is null or g.created_at >= p.link_reset_at)
     order by g.kind = 'named', g.created_at, g.id limit 1 for update of g`;
  return g ? { id: g.id, firstName: g.firstName, addedByOrganiser: g.addedByOrganiser, state: g.state, answeredAt: g.answeredAt, sentAt: hashes.indexOf(g.tokenHash) } : null;
}

/**
 * Moves what the guest said to the member and removes the guest. The member row exists and is approved.
 * What the member already said wins over what they said as a guest. A guest who was going keeps their
 * seat, and one waiting in line keeps their place there. Returns false when their food needs could not
 * move (an account needs its own yes to keep them), so the page can ask for them again.
 *
 * `letSeatGo`: the member is going already, or can't go, so the guest's seat or place in line is let go, not moved.
 *
 * Every table with a guest's own rows is here. Can'ts, rejects and re-pick asks are not: no route lets a
 * guest write one.
 */
export async function moveGuestPlace(tx: Tx, planId: string, userId: string, guest: GuestPlace, letSeatGo: boolean): Promise<{ foodNeedsMoved: boolean }> {
  if (guest.addedByOrganiser) throw new Error("A name the organiser added does not move.");
  const g = guest.id;
  // One set of votes: a member who has voted keeps theirs, and the guest's go with the guest.
  await tx`update public.votes set user_id = ${userId}, guest_id = null, updated_at = now()
            where plan_id = ${planId} and guest_id = ${g}
              and not exists (select 1 from public.votes v where v.plan_id = ${planId} and v.user_id = ${userId})`;
  await tx`update public.plan_slot_answers set user_id = ${userId}, guest_id = null, updated_at = now()
            where plan_id = ${planId} and guest_id = ${g}
              and not exists (select 1 from public.plan_slot_answers a where a.plan_id = ${planId} and a.user_id = ${userId})`;
  await tx`insert into public.plan_still_coming (plan_id, user_id, answer, answered_at)
           select plan_id, ${userId}::uuid, answer, answered_at from public.plan_guest_still_coming
            where plan_id = ${planId} and guest_id = ${g} on conflict (plan_id, user_id) do nothing`;
  await tx`update public.pitches set pitched_by = ${userId}, guest_id = null, updated_at = now()
            where plan_id = ${planId} and guest_id = ${g}`;
  await tx`update public.plan_album_photos set user_id = ${userId}, guest_id = null where plan_id = ${planId} and guest_id = ${g}`;
  // plan/25: a suggestion on an "I decide" plan names its guest inside the plan's settings.
  await tx`update public.plans set settings = replace(settings::text, ${g}::text, ${userId}::text)::jsonb
            where id = ${planId} and settings -> 'i_decide' is not null`;
  await moveBillShares(tx, planId, userId, guest);
  const foodNeedsMoved = await moveLimits(tx, planId, userId, g);

  // The line: their place in it moves, unless they already wait there as a member.
  if (!letSeatGo)
    await tx`update public.plan_seat_line set user_id = ${userId}, guest_id = null, updated_at = now()
            where plan_id = ${planId} and guest_id = ${g}
              and not exists (select 1 from public.plan_seat_line l where l.plan_id = ${planId} and l.user_id = ${userId})`;
  // The seat of a guest who is going is held for the member while the guest goes, so nobody in line gets it
  // in between. The seat guard clears the hold when the member sits down (the caller, next).
  if (guest.state === "in" && !letSeatGo)
    await tx`insert into public.plan_seat_line (plan_id, user_id, offered_at, offer_expires_at)
             values (${planId}, ${userId}, now(), now() + interval '15 minutes')
             on conflict (plan_id, user_id) where user_id is not null
             do update set offered_at = excluded.offered_at, offer_expires_at = excluded.offer_expires_at, lapsed_at = null, updated_at = now()`;
  await tx`delete from public.plan_guests where plan_id = ${planId} and id = ${g}`;
  return { foodNeedsMoved };
}

/** The question a join asks before anything changes: this browser holds a place, is it yours? */
export const whosePlace = (g: GuestPlace) => ({ firstName: g.firstName, ...(g.addedByOrganiser ? { addedByOrganiser: true as const } : {}) });

/** Somebody who joined with a name the organiser added now answers as themself: the organiser hears it once per person. */
export async function tellAddedNameJoined(tx: Tx, plan: { id: string; organiserId: string | null }, userId: string, guest: GuestPlace): Promise<void> {
  if (!plan.organiserId || plan.organiserId === userId) return;
  await queueNotification(tx, { userId: plan.organiserId, type: "plan_added_name_joined", payload: { planId: plan.id },
    dedupeKey: `plan_added_name_joined:${plan.id}:${guest.id}:${userId}` });
}

/** Money stays in the bill: the guest's part becomes the member's, unless the member already has one there:
 * then both stay, and the guest's is marked as this member's, so it loses its name when the account is deleted. The
 * name they had as a guest is in the bill message in the plan chat; the part remembers it for the same reason. */
async function moveBillShares(tx: Tx, planId: string, userId: string, guest: GuestPlace): Promise<void> {
  const guestId = guest.id;
  const moved = await tx<{ squareUpId: string }[]>`
    insert into public.square_up_shares (square_up_id, user_id, amount_minor, state, paid_in, reminders_sent, not_arrived, created_at, names)
    select s.square_up_id, ${userId}::uuid, s.amount_minor, s.state, s.paid_in, s.reminders_sent, s.not_arrived, s.created_at,
           array_remove(array[s.first_name, ${guest.firstName}::text], null)
      from public.square_up_guest_shares s join public.square_ups u on u.id = s.square_up_id
     where u.plan_id = ${planId} and s.guest_id = ${guestId}
    on conflict (square_up_id, user_id) do nothing returning square_up_id`;
  const ids = moved.map((m) => m.squareUpId);
  await tx`delete from public.square_up_guest_shares where guest_id = ${guestId} and square_up_id = any(${ids}::uuid[])`;
  await tx`update public.square_up_guest_shares set member_id = ${userId}, updated_at = now() where guest_id = ${guestId}`;
  if (ids.length === 0) return;
  await tx`update public.square_ups set draft = replace(draft::text, ${guestId}::text, ${userId}::text)::jsonb, updated_at = now()
            where id = any(${ids}::uuid[]) and draft is not null`;
}

/**
 * A guest's limits for this plan. Spend and areas move. Food needs and allergies are sensitive: the guest's
 * yes was for the guest place, and an account keeps them only with its own yes (sensitive_profile). A limit
 * the member already set for this plan stays as it is.
 */
async function moveLimits(tx: Tx, planId: string, userId: string, guestId: string): Promise<boolean> {
  const [l] = await tx<{ food: boolean; consent: boolean }[]>`
    select cardinality(l.diet) + cardinality(l.allergies) > 0 as food,
           coalesce((select c.granted from public.consents c where c.user_id = ${userId} and c.type = 'sensitive_profile'
                      order by c.seq desc limit 1), false) as consent
      from public.plan_guest_limits l where l.guest_id = ${guestId}`;
  if (!l) return true;
  await tx`
    insert into public.plan_private_needs as n (plan_id, user_id, budget_cap_minor, currency, budget_cap_set, cant_travel_areas, diet, allergies)
    select plan_id, ${userId}::uuid, max_spend_minor, currency, max_spend_minor is not null,
           case when cardinality(cant_travel_areas) > 0 then cant_travel_areas end,
           case when ${l.consent} and cardinality(diet) > 0 then diet end,
           case when ${l.consent} and cardinality(allergies) > 0 then allergies end
      from public.plan_guest_limits where guest_id = ${guestId}
    on conflict (plan_id, user_id) do update set
      budget_cap_minor = case when n.budget_cap_set or n.budget_cap_minor is not null then n.budget_cap_minor else excluded.budget_cap_minor end,
      currency = case when n.budget_cap_set or n.budget_cap_minor is not null then n.currency else coalesce(excluded.currency, n.currency) end,
      budget_cap_set = n.budget_cap_set or excluded.budget_cap_set,
      cant_travel_areas = coalesce(n.cant_travel_areas, excluded.cant_travel_areas),
      diet = coalesce(n.diet, excluded.diet),
      allergies = coalesce(n.allergies, excluded.allergies),
      updated_at = now()`;
  return l.consent || !l.food;
}
