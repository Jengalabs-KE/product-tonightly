import type { Context } from "hono";
import type { Deps } from "../deps";
import type { Tx } from "./db";
import { ApiError, notFound } from "./errors";

/**
 * Who 18+ and 21+ places are kept away from (docs/product/12 section 7, decision 58): only people who
 * said themselves that they are under 18. Nobody is asked, and no answer leaves nothing out.
 *
 * The stricter of two limits counts everywhere: the event's or the thing's own, and its venue's.
 */

/** Our own web server sends this for a browser whose signed-in person said they are under 18. It can only leave places out. */
export const LEAVE_OUT_18_HEADER = "x-leave-out-18";

export async function saidUnder18(tx: Tx, userId: string): Promise<boolean> {
  const [r] = await tx<{ under: boolean }[]>`select private.said_under_18(${userId}) as under`;
  return r?.under === true;
}

/** Should 18+ places be left out of this answer? */
export async function leaveOut18(deps: Pick<Deps, "db">, userId: string | null | undefined, c?: Pick<Context, "req">): Promise<boolean> {
  if (c?.req.header(LEAVE_OUT_18_HEADER) === "1") return true;
  return userId ? deps.db.service(userId, (tx) => saidUnder18(tx, userId)) : false;
}

export const isAdult = (limit: number | null | undefined): boolean => (limit ?? 0) >= 18;

/** The same, from the flag words of a ranked row ("adults_only", "age_limit:21"). */
export const flaggedAdult = (flags: readonly string[] | null | undefined): boolean =>
  (flags ?? []).some((f) => f === "adults_only" || (f.startsWith("age_limit:") && isAdult(Number(f.slice("age_limit:".length)))));

export interface Target {
  placeId?: string | null;
  eventId?: string | null;
  activityId?: string | null;
}

/** Of these places, events and things to do, the ids that are 18+ or stricter. */
export async function adultIds(tx: Tx, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await tx<{ id: string }[]>`
    select p.id from public.places p where p.id = any(${ids}::uuid[]) and p.age_limit >= 18
    union all
    select e.id from public.events e left join public.places p on p.id = e.place_id
     where e.id = any(${ids}::uuid[]) and greatest(e.age_limit, p.age_limit) >= 18
    union all
    select a.id from public.activities a left join public.places p on p.id = a.place_id
     where a.id = any(${ids}::uuid[]) and greatest(a.age_limit, p.age_limit) >= 18`;
  return new Set(rows.map((r) => r.id));
}

export async function isAdultTarget(tx: Tx, t: Target): Promise<boolean> {
  return (await adultIds(tx, [t.placeId, t.eventId, t.activityId].filter((x): x is string => !!x))).size > 0;
}

/** Said only to the person it is about. For anyone else the place "doesn't fit everyone's needs", and no more. */
export const OWN_UNDER_18 = "That place is 18+, and you told us you're under 18, so it can't be picked.";

/** Refuses an 18+ place, event or thing to do for someone who said they are under 18. */
export async function refuseAdultTarget(tx: Tx, userId: string, t: Target): Promise<void> {
  if ((await saidUnder18(tx, userId)) && (await isAdultTarget(tx, t))) throw new ApiError(409, "conflict", OWN_UNDER_18);
}

/** The same for a page or a list about one of them: it answers as not listed, and says why. */
export async function hideAdultTarget(deps: Pick<Deps, "db">, userId: string | null | undefined, t: Target, c?: Pick<Context, "req">): Promise<void> {
  if ((await leaveOut18(deps, userId, c)) && (await deps.db.service(null, (tx) => isAdultTarget(tx, t))))
    throw notFound(`That ${t.eventId ? "event" : t.activityId ? "thing to do" : "place"} is 18+, and you told us you're under 18.`);
}

/** The booking of a plan: neither the organiser nor anyone who is in may have said they are under 18. */
export async function refuseAdultBooking(tx: Tx, planId: string, userId: string, placeId: string): Promise<void> {
  if (!(await isAdultTarget(tx, { placeId }))) return;
  if (await saidUnder18(tx, userId)) throw new ApiError(409, "conflict", "That place is 18+, and you told us you're under 18, so it can't be booked.");
  const [other] = await tx<{ ok: number }[]>`
    select 1 as ok from public.plan_members m
     where m.plan_id = ${planId} and m.join_approved and m.state = 'in' and private.said_under_18(m.user_id) limit 1`;
  if (other) throw new ApiError(409, "conflict", "That place doesn't fit everyone's needs, so it can't be booked.");
}
