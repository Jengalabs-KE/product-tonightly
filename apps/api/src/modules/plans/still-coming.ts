/**
 * T35 (plan/17; plan/19 3b.3): "Still coming? Yes / No / Late" and the organiser's "resize the
 * booking?" offer. The rules are the engine's (`v2.stillComingAt`, `v2.stateForAnswer`,
 * `v2.resizeOffer`); this file reads and writes the rows. Everything runs with the service key, so
 * every check is in code.
 *
 * - The check (timer kind `still_on_check`, armed by `scheduleNightTimers`) is asked 3 hours before
 *   the table of a decided plan, booked or not. It goes to approved members who are Going or
 *   Maybe (one notification each, `plan_still_coming`, capped in services/notify like K14's
 *   prompt). Guests have no account: their card shows the question once it is asked.
 * - Answers: "no" sets the person `out`, "yes" and "late" set them `in`; "late" is kept and shown to
 *   the organiser and co-organiser. A person changes only their own answer, until the plan has
 *   happened. A "yes" is K14's "Still on" (the table release by timer is not built here).
 * - After a "no" (from the check, or Can't go on a decided plan) the counted head count drops on its
 *   own (it counts `in`); a head count set by hand is left alone (read, never written). The resize
 *   offer counts from the booked size: people who were Going when the booking's size was set and
 *   are not now, less those who joined since, not the people in the app (friends without the app
 *   are still coming). Leaving by deleting the row counts too. It is shown to the
 *   organiser and co-organiser, and pushed (`plan_resize_offer`) only when the numbers differ by 2
 *   or more. Nothing here
 *   changes a booking: that is their tap, through `bookings/self` (`resizeSelfBooking`) or the desk.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError, conflict } from "../../lib/errors";
import { FINAL_STATES, isSelfRoute } from "../bookings/self/routes";
import { askKeepOrCancel } from "./close";
import { lockPlanRow, type PlanRow } from "./engine";
import { scheduleNightTimers, tableTimeOf } from "./timers";

export type StillComingAnswer = v2.StillComingAnswer;

const CLOSED = ["cancelled", "expired", "happened"];

async function dbNow(tx: Tx): Promise<number> {
  const [r] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  return r!.now;
}

async function decidedAt(tx: Tx, planId: string): Promise<number | undefined> {
  const [r] = await tx<{ at: Date | null }[]>`select max(created_at) as at from public.plan_results where plan_id = ${planId}`;
  return r?.at ? r.at.getTime() : undefined;
}

/** The table time the check was last asked for, or null when it has not been asked. */
async function askedFor(tx: Tx, planId: string): Promise<Date | null> {
  const [r] = await tx<{ stillComingFor: Date | null }[]>`select still_coming_for from public.plans where id = ${planId}`;
  return r?.stillComingFor ?? null;
}

// The check ------------------------------------------------------------------------------------------

/**
 * The `still_on_check` timer fired. Asks once per table time; a moved time asks again (old answers
 * are cleared, states stay). Nothing for an open or closed plan, a plan decided later than 3 hours
 * before the table, or after the table time. Early (the table moved later): arms the right one.
 */
export async function stillComingCheck(tx: Tx, planId: string): Promise<Record<string, unknown>> {
  let row: PlanRow;
  try {
    row = await lockPlanRow(tx, planId, true);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { action: "gone" };
    throw e;
  }
  if (!(v2.STILL_COMING_STATUSES as readonly string[]).includes(row.status)) return { action: "not_applicable", status: row.status };
  const now = await dbNow(tx);
  const table = tableTimeOf(row);
  if (now >= table) return { action: "table_passed" };
  const due = v2.stillComingAt({ status: row.status, tableTime: table, decidedAt: (await decidedAt(tx, planId)) ?? now, now });
  if (due === undefined) return { action: "decided_late" };
  if (now < due) {
    await scheduleNightTimers(tx, planId, row.status, table, now, row.stateVersion);
    return { action: "early" };
  }
  const asked = await askedFor(tx, planId);
  if (asked && asked.getTime() === table) return { action: "already_asked" };
  // A new table time: answers to the old one no longer hold (an old "late" is not shown again).
  await tx`update public.plan_members set still_coming = null, still_coming_at = null where plan_id = ${planId} and still_coming is not null`;
  await tx`update public.plan_guests set still_coming = null, still_coming_at = null where plan_id = ${planId} and still_coming is not null`;
  await tx`update public.plans set still_coming_asked_at = now(), still_coming_for = ${new Date(table)}, updated_at = now() where id = ${planId}`;
  const sent = await tx`
    insert into public.notifications (user_id, type, payload)
    select user_id, 'plan_still_coming', ${tx.json({ planId, tableTime: new Date(table).toISOString() } as never)}
      from public.plan_members where plan_id = ${planId} and join_approved and state in ('in', 'maybe')
    returning id`;
  return { action: "asked", asked: sent.length };
}

// Answers -------------------------------------------------------------------------------------------

function answerGate(row: Pick<PlanRow, "status">, asked: Date | null): void {
  if (CLOSED.includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
  if (!v2.canAnswerStillComing(row.status, asked !== null))
    throw conflict("conflict", "There's no \"Still coming?\" to answer yet. Say Going, Maybe or Can't go instead.");
}

/**
 * A member answers "Still coming?" for themselves. The caller holds the plan row lock and has
 * checked that the caller is an approved member.
 */
export async function answerMemberStillComing(tx: Tx, row: PlanRow, userId: string, answer: StillComingAnswer): Promise<void> {
  answerGate(row, await askedFor(tx, row.id));
  const state = v2.stateForAnswer(answer);
  await tx`update public.plan_members set state = ${state}, still_coming = ${answer}, still_coming_at = now(),
             answered_at = coalesce(answered_at, now()), updated_at = now()
            where plan_id = ${row.id} and user_id = ${userId}`;
  // The same availability rows as Going and Can't go (plans/routes.ts setMyState).
  if (state === "out") {
    await tx`insert into public.plan_availability (plan_id, user_id, answer) values (${row.id}, ${userId}, 'cant')
             on conflict (plan_id, user_id) do update set answer = 'cant', ranges = '{}', updated_at = now()`;
    await askKeepOrCancel(tx, row);
    await afterDropOut(tx, row);
  } else {
    await tx`update public.plan_availability set answer = 'works', ranges = '{}', updated_at = now()
              where plan_id = ${row.id} and user_id = ${userId} and answer = 'cant'`;
  }
}

/**
 * A guest answers "Still coming?" for themselves (guest routes; plan and guest rows locked). A
 * named guest cannot say no: only the organiser takes a name off (plan/12 1.4).
 */
export async function answerGuestStillComing(
  tx: Tx,
  row: { id: string; status: string },
  guest: { id: string; kind?: "light" | "named" },
  answer: StillComingAnswer,
): Promise<"in" | "out"> {
  answerGate(row, await askedFor(tx, row.id));
  const state = v2.stateForAnswer(answer);
  if (state === "out" && guest.kind === "named")
    throw conflict("conflict", "The organiser added your name. Ask them if you can't make it.");
  if (state === "out") {
    // As the guest's Can't go: their pick goes, so the counts leave them out.
    await tx`delete from public.votes where plan_id = ${row.id} and guest_id = ${guest.id} and kind = 'pick'`;
  }
  await tx`update public.plan_guests set state = ${state}, still_coming = ${answer}, still_coming_at = now(),
             answered_at = now(), updated_at = now() where id = ${guest.id}`;
  if (state === "out") {
    const full = await lockPlanRow(tx, row.id, false);
    await askKeepOrCancel(tx, full);
    await afterDropOut(tx, full);
  }
  return state;
}

/** The caller's own answer to the check, and whether it has been asked (members). */
export async function myStillComing(tx: Tx, planId: string, userId: string): Promise<{ askedFor: string | null; answer: StillComingAnswer | null }> {
  const asked = await askedFor(tx, planId);
  const [m] = await tx<{ stillComing: StillComingAnswer | null }[]>`
    select still_coming from public.plan_members where plan_id = ${planId} and user_id = ${userId}`;
  return { askedFor: asked ? asked.toISOString() : null, answer: m?.stillComing ?? null };
}

/** For the guest card: whether the check is asked, and this guest's answer. */
export async function guestStillComing(tx: Tx, planId: string, guestId: string | null): Promise<{ askedFor: string | null; answer: StillComingAnswer | null }> {
  const asked = await askedFor(tx, planId);
  if (!guestId) return { askedFor: asked ? asked.toISOString() : null, answer: null };
  const [g] = await tx<{ stillComing: StillComingAnswer | null }[]>`select still_coming from public.plan_guests where id = ${guestId}`;
  return { askedFor: asked ? asked.toISOString() : null, answer: g?.stillComing ?? null };
}

// The resize offer -----------------------------------------------------------------------------------

interface LiveBooking {
  id: string;
  route: string;
  partySize: number;
}

/** The plan's live booking (asked for or confirmed), newest first; null when there is none. */
async function liveBooking(tx: Tx, planId: string): Promise<LiveBooking | null> {
  const [b] = await tx<LiveBooking[]>`
    select id, route, party_size from public.bookings
     where plan_id = ${planId} and (state = 'confirmed' or state not in ${tx(FINAL_STATES as unknown as string[])})
     order by created_at desc, id desc limit 1`;
  return b ?? null;
}

interface Headcount {
  /** Approved members and guests who are `in` now. */
  going: number;
  /** The head count set by hand (`plans.head_count`), or null. Read only, never written here. */
  headCount: number | null;
  /** People who were `in` when the booking's size was set and are not `in` now (left, or removed). */
  drops: number;
  /** People who are `in` now and were not when the booking's size was set. */
  joins: number;
}

/**
 * The numbers the resize offer needs (the rule is `v2.resizeOffer`). The private `booking_going`
 * rows hold who was Going when this booking's size was set (at the booking and at each change), so a
 * resize starts the count again. A drop is someone in it with no live Going row now (a deleted row
 * counts); a join is someone Going now who is not in it. Someone who left and came back is neither.
 */
async function headcountFor(tx: Tx, planId: string, bookingId: string): Promise<Headcount> {
  const [r] = await tx<{ going: number; headCount: number | null; drops: number; joins: number }[]>`
    with live as (
      select user_id, null::uuid as guest_id from public.plan_members where plan_id = ${planId} and join_approved and state = 'in'
      union all
      select null::uuid, id from public.plan_guests where plan_id = ${planId} and join_approved and state = 'in'
    )
    select (select count(*) from live)::int as going,
           (select head_count from public.plans where id = ${planId}) as head_count,
           (select count(*) from public.booking_going s where s.booking_id = ${bookingId}
             and not exists (select 1 from live l where (s.user_id is not null and l.user_id = s.user_id)
                                                     or (s.guest_id is not null and l.guest_id = s.guest_id)))::int as drops,
           (select count(*) from live l where not exists (select 1 from public.booking_going s where s.booking_id = ${bookingId}
                                                           and ((l.user_id is not null and s.user_id = l.user_id)
                                                             or (l.guest_id is not null and s.guest_id = l.guest_id))))::int as joins`;
  return r!;
}

function viewerOf(row: Pick<PlanRow, "organiserId" | "coOrganiserId">, userId: string): "organiser" | "co_organiser" | "other" {
  if (row.organiserId === userId) return "organiser";
  if (row.coOrganiserId === userId) return "co_organiser";
  return "other";
}

export interface ResizeOfferView {
  bookingId: string;
  bookedFor: number;
  going: number;
  /** `self`: the organiser or co-organiser resizes it here (`resizeSelfBooking`). `desk`: the organiser asks the desk. */
  how: "self" | "desk";
}

/** The offer as this caller sees it: the organiser and co-organiser only, on a booking or booked plan. */
export async function resizeOfferFor(tx: Tx, row: PlanRow, callerId: string): Promise<ResizeOfferView | null> {
  if (row.status !== "booking" && row.status !== "booked") return null;
  const viewer = viewerOf(row, callerId);
  if (viewer === "other") return null;
  const b = await liveBooking(tx, row.id);
  if (!b) return null;
  const hc = await headcountFor(tx, row.id, b.id);
  const offer = v2.resizeOffer({ bookedFor: b.partySize, going: hc.going, headCount: hc.headCount, drops: hc.drops, joins: hc.joins, viewer });
  if (!offer.show) return null;
  return { bookingId: b.id, bookedFor: offer.bookedFor, going: offer.going, how: isSelfRoute(b.route) ? "self" : "desk" };
}

/**
 * After someone drops out of a decided plan: push the resize offer to the organiser and
 * co-organiser when the booking is now 2 or more larger than the people going. Once per booking and
 * booked size, so later drop-outs stay in the app (the plan view always shows the offer).
 */
export async function afterDropOut(tx: Tx, row: PlanRow): Promise<void> {
  if (row.status !== "booking" && row.status !== "booked") return;
  const b = await liveBooking(tx, row.id);
  if (!b) return;
  const hc = await headcountFor(tx, row.id, b.id);
  const offer = v2.resizeOffer({ bookedFor: b.partySize, going: hc.going, headCount: hc.headCount, drops: hc.drops, joins: hc.joins, viewer: "organiser" });
  if (!offer.show || !offer.push) return;
  const to = [row.organiserId, row.coOrganiserId].filter((id): id is string => !!id);
  for (const userId of new Set(to)) {
    const [sent] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.notifications
       where user_id = ${userId} and type = 'plan_resize_offer' and payload ->> 'planId' = ${row.id}
         and payload ->> 'bookingId' = ${b.id} and (payload ->> 'bookedFor')::int = ${b.partySize}`;
    if (sent!.n > 0) continue;
    await tx`insert into public.notifications (user_id, type, payload)
             values (${userId}, 'plan_resize_offer', ${tx.json({ planId: row.id, bookingId: b.id, bookedFor: b.partySize, going: offer.going } as never)})`;
  }
}

/**
 * The still-coming part of the plan view. Everyone sees whether the check was asked and their own
 * answer. The organiser and co-organiser also see the counts and who said they'll be late (late
 * people are Going, so naming them names nobody behind a Can't go), and the resize offer.
 */
export async function stillComingView(tx: Tx, row: PlanRow, callerId: string) {
  const mine = await myStillComing(tx, row.id, callerId);
  const host = viewerOf(row, callerId) !== "other";
  let summary: { yes: number; no: number; late: number; waiting: number; lateNames: string[] } | null = null;
  if (host && mine.askedFor) {
    // A named guest is counted, never named (plans/card.ts); members and light guests by first name.
    const rows = await tx<{ stillComing: StillComingAnswer | null; state: string; firstName: string | null }[]>`
      select m.still_coming, m.state, u.first_name from public.plan_members m left join public.users u on u.id = m.user_id
       where m.plan_id = ${row.id} and m.join_approved
      union all
      select g.still_coming, g.state, case when g.kind = 'light' then g.first_name else 'A guest' end
        from public.plan_guests g where g.plan_id = ${row.id} and g.join_approved`;
    const n = (a: StillComingAnswer) => rows.filter((r) => r.stillComing === a).length;
    summary = {
      yes: n("yes"),
      no: n("no"),
      late: n("late"),
      waiting: rows.filter((r) => r.stillComing === null && (r.state === "in" || r.state === "maybe")).length,
      lateNames: rows.filter((r) => r.stillComing === "late").map((r) => r.firstName ?? "A friend").sort(),
    };
  }
  return {
    stillComing: { askedFor: mine.askedFor, myAnswer: mine.answer, ...(summary ? { summary } : {}) },
    resizeOffer: await resizeOfferFor(tx, row, callerId),
  };
}
