/**
 * The night (B16 screens 33 and 35; plan/13 V5): "We're here", "I'm home safe" and "Did you go?".
 *
 * - Only an approved member of the Plan, and only once the Plan is decided.
 * - "Did you go?" only once the agreed time has started (or the Plan has happened).
 * - "We're here" and "Yes, we went" end the night (plans/happened.ts). "No" changes nothing else.
 * - Words and times only. No location is sent or kept; leaving the Plan removes the row.
 * - Everyone in the Plan sees who is here and who is home safe; "Did you go?" shows as counts.
 * - The first "I'm home safe" tap also puts one system line in the Plan chat and queues one notification
 *   for each other member who is still in (not the sender). A second tap does neither.
 */
import { iso, type Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { markHappened } from "../plans/happened";
import { requireMember } from "../plans/read";

const DECIDED = ["locked", "booking", "booked", "happened"];

/**
 * `forUpdate` is for the taps that can end the night. It locks the Plan row first, as every other
 * writer does, so the status read here still holds when the tap is written.
 */
async function decidedPlan(tx: Tx, planId: string, userId: string, forUpdate = false) {
  await requireMember(tx, planId, userId);
  const [p] = await tx<{ status: string; started: boolean }[]>`
    select status, coalesce(lower(coalesce(agreed_window, proposed_window)) <= now(), true) as started
      from public.plans where id = ${planId} ${forUpdate ? tx`for update` : tx``}`;
  if (!p || !DECIDED.includes(p.status)) throw new ApiError(409, "conflict", "This Plan isn't decided yet. The night starts once it is.");
  return p;
}

async function readNight(tx: Tx, planId: string, userId: string) {
  const rows = await tx<{ userId: string; hereAt: Date | null; homeSafeAt: Date | null; went: boolean | null }[]>`
    select n.user_id, n.here_at, n.home_safe_at, n.went from public.plan_night n
      join public.plan_members m on m.plan_id = n.plan_id and m.user_id = n.user_id and m.join_approved
     where n.plan_id = ${planId}`;
  const me = rows.find((r) => r.userId === userId);
  const marks = (pick: (r: (typeof rows)[number]) => Date | null) =>
    rows.filter((r) => pick(r)).sort((a, b) => pick(a)!.getTime() - pick(b)!.getTime() || a.userId.localeCompare(b.userId))
      .map((r) => ({ userId: r.userId, at: pick(r)!.toISOString() }));
  return {
    planId,
    here: marks((r) => r.hereAt),
    homeSafe: marks((r) => r.homeSafeAt),
    went: { yes: rows.filter((r) => r.went === true).length, no: rows.filter((r) => r.went === false).length },
    me: { hereAt: iso(me?.hereAt), homeSafeAt: iso(me?.homeSafeAt), went: me?.went ?? null },
  };
}

/** One system line in the Plan chat and one notification for each other person still in the Plan. */
async function tellCrewHomeSafe(tx: Tx, planId: string, userId: string) {
  const [u] = await tx<{ firstName: string | null }[]>`select first_name from public.users where id = ${userId}`;
  const name = u?.firstName?.replace(/\s+/g, " ").trim().slice(0, 60) || "Someone";
  await tx`insert into public.plan_messages (plan_id, author_id, author_kind, kind, body)
           values (${planId}, ${userId}, 'system', 'home_safe', ${`${name} is home safe.`})`;
  // The first name goes in the payload so the notify service has its words without another look-up.
  await tx`insert into public.notifications (user_id, type, payload)
           select user_id, 'night_home_safe', ${tx.json({ planId, memberId: userId, firstName: name })} from public.plan_members
            where plan_id = ${planId} and join_approved and state <> 'out' and user_id <> ${userId}`;
}

export const nightHandlers: Handlers = {
  getNight: handler("getNight", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await decidedPlan(tx, params.planId, user.userId);
      return readNight(tx, params.planId, user.userId);
    })),

  nightHere: handler("nightHere", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await decidedPlan(tx, params.planId, user.userId, true);
      // The first tap counts; a second one changes nothing.
      await tx`insert into public.plan_night (plan_id, user_id, here_at) values (${params.planId}, ${user.userId}, now())
               on conflict (plan_id, user_id) do update set here_at = coalesce(plan_night.here_at, now()), updated_at = now()`;
      await markHappened(tx, { planId: params.planId, userId: user.userId, evidence: "self" });
      return readNight(tx, params.planId, user.userId);
    })),

  nightHomeSafe: handler("nightHomeSafe", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await decidedPlan(tx, params.planId, user.userId);
      await tx`insert into public.plan_night (plan_id, user_id) values (${params.planId}, ${user.userId}) on conflict (plan_id, user_id) do nothing`;
      // Only the first tap sets the time, and only the first tap tells the crew. The update takes the row's
      // lock, so two taps at once cannot both see it empty: the second one finds no row and tells nobody.
      const first = await tx<{ userId: string }[]>`
        update public.plan_night set home_safe_at = now(), updated_at = now()
         where plan_id = ${params.planId} and user_id = ${user.userId} and home_safe_at is null returning user_id`;
      if (first.length) await tellCrewHomeSafe(tx, params.planId, user.userId);
      return readNight(tx, params.planId, user.userId);
    })),

  nightWent: handler("nightWent", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      const p = await decidedPlan(tx, params.planId, user.userId, body.went);
      if (!p.started && p.status !== "happened") throw new ApiError(409, "conflict", "Ask me again once the night has started.");
      await tx`insert into public.plan_night (plan_id, user_id, went, went_at) values (${params.planId}, ${user.userId}, ${body.went}, now())
               on conflict (plan_id, user_id) do update set went = excluded.went, went_at = now(), updated_at = now()`;
      if (body.went) await markHappened(tx, { planId: params.planId, userId: user.userId, evidence: "self" });
      return readNight(tx, params.planId, user.userId);
    })),
};
