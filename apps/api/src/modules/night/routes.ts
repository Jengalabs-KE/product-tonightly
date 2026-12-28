/**
 * The night (B16 screens 33 and 35; plan/13 V5): "We're here", "I'm home safe" and "Did you go?".
 *
 * - Only an approved member of the Plan, and only once the Plan is decided.
 * - "Did you go?" only once the agreed time has started (or the Plan has happened).
 * - "We're here" and "Yes, we went" end the night (plans/happened.ts). "No" changes nothing else.
 * - Words and times only. No location is sent or kept; leaving the Plan removes the row.
 * - Everyone in the Plan sees who is here and who is home safe, never across a block; "Did you go?" shows as counts.
 * - The first "I'm home safe" tap also puts one system line in the Plan chat and queues one notification
 *   for each other member who is still in (not the sender, nor anyone blocked either way). A second tap does neither.
 * - "Home safe?" (T42): a member who is in asks the crew once the Plan has started; one notification to
 *   each other member still in who hasn't said they're home. One ask per Plan per 30 minutes, kept here.
 */
import { HOME_SAFE_ASK_EVERY_MIN } from "@tonightly/contracts";
import { iso, type Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { toldWindow } from "../plans/booked-time";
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
    select p.status, coalesce(lower(${toldWindow(tx, "p")}) <= now(), true) as started
      from public.plans p where p.id = ${planId} ${forUpdate ? tx`for update of p` : tx``}`;
  if (!p || !DECIDED.includes(p.status)) throw new ApiError(409, "conflict", "This Plan isn't decided yet. The night starts once it is.");
  return p;
}

async function readNight(tx: Tx, planId: string, userId: string) {
  const rows = await tx<{ userId: string; hereAt: Date | null; homeSafeAt: Date | null; went: boolean | null; blocked: boolean }[]>`
    select n.user_id, n.here_at, n.home_safe_at, n.went, private.is_blocked_between(n.user_id, ${userId}::uuid) as blocked from public.plan_night n
      join public.plan_members m on m.plan_id = n.plan_id and m.user_id = n.user_id and m.join_approved
     where n.plan_id = ${planId}`;
  const me = rows.find((r) => r.userId === userId);
  const marks = (pick: (r: (typeof rows)[number]) => Date | null) =>
    rows.filter((r) => !r.blocked && pick(r)).sort((a, b) => pick(a)!.getTime() - pick(b)!.getTime() || a.userId.localeCompare(b.userId))
      .map((r) => ({ userId: r.userId, at: pick(r)!.toISOString() }));
  // An ask from someone on either side of a block is not shown to this person. The 30-minute limit still holds.
  // "To me" is true only for someone the last ask was sent to: its notice is written in the same transaction.
  const [ask] = await tx<{ askedAt: Date; toMe: boolean }[]>`
    select a.asked_at, exists (select 1 from public.notifications n
                                where n.user_id = ${userId} and n.created_at >= a.asked_at
                                  and n.type = 'night_home_safe_ask' and n.payload->>'planId' = ${planId}) as to_me
      from public.plan_night_asks a
     where a.plan_id = ${planId} and (a.asked_by is null or not private.is_blocked_between(a.asked_by, ${userId}::uuid))`;
  return {
    planId,
    here: marks((r) => r.hereAt),
    homeSafe: marks((r) => r.homeSafeAt),
    went: { yes: rows.filter((r) => r.went === true).length, no: rows.filter((r) => r.went === false).length },
    me: { hereAt: iso(me?.hereAt), homeSafeAt: iso(me?.homeSafeAt), went: me?.went ?? null },
    ask: ask ? { lastAt: ask.askedAt.toISOString(), nextAt: new Date(ask.askedAt.getTime() + HOME_SAFE_ASK_EVERY_MIN * 60_000).toISOString(), toMe: ask.toMe } : null,
  };
}

/**
 * "Home safe?" to the crew (T42). Only a member (never a web guest) who is in, only once the decided Plan has started.
 * One notification to each other member still in who has not said they're home; never the asker, never
 * someone who left, never a guest (no app, nothing to push to),
 * never anyone on either side of a block with the asker. At most one ask per Plan per HOME_SAFE_ASK_EVERY_MIN minutes: the Plan row is locked
 * first, and the ask row is written only when the last one is old enough, so two taps at once send one.
 * Words and times only: no place goes in or out.
 */
async function askCrewHomeSafe(tx: Tx, planId: string, userId: string): Promise<{ outcome: "sent" | "too_soon" | "nobody_to_ask"; asked: number }> {
  const p = await decidedPlan(tx, planId, userId, true);
  if (!p.started && p.status !== "happened") throw new ApiError(409, "conflict", "You can ask once the night has started.");
  const [mine] = await tx<{ state: string }[]>`
    select state from public.plan_members where plan_id = ${planId} and user_id = ${userId} and join_approved`;
  if (mine?.state !== "in") throw new ApiError(409, "conflict", "Only people who are in the plan can ask the crew.");
  const [last] = await tx<{ fresh: boolean }[]>`
    select asked_at > now() - make_interval(mins => ${HOME_SAFE_ASK_EVERY_MIN}) as fresh from public.plan_night_asks where plan_id = ${planId}`;
  if (last?.fresh) return { outcome: "too_soon", asked: 0 };
  const to = await tx<{ userId: string }[]>`
    select m.user_id from public.plan_members m
      join public.users u on u.id = m.user_id
      left join public.plan_night n on n.plan_id = m.plan_id and n.user_id = m.user_id
     where m.plan_id = ${planId} and m.join_approved and m.state = 'in' and u.kind <> 'guest' and m.user_id <> ${userId} and n.home_safe_at is null
       and not private.is_blocked_between(${userId}::uuid, m.user_id)`;
  if (!to.length) return { outcome: "nobody_to_ask", asked: 0 };
  // Written only when the last ask is old enough. The Plan row lock above already orders two taps; this
  // condition holds the limit even for a writer that did not take that lock.
  const wrote = await tx<{ planId: string }[]>`
    insert into public.plan_night_asks (plan_id, asked_by, asked_at) values (${planId}, ${userId}, now())
    on conflict (plan_id) do update set asked_by = excluded.asked_by, asked_at = excluded.asked_at
     where plan_night_asks.asked_at <= now() - make_interval(mins => ${HOME_SAFE_ASK_EVERY_MIN})
    returning plan_id`;
  if (!wrote.length) return { outcome: "too_soon", asked: 0 };
  const [u] = await tx<{ firstName: string | null }[]>`select first_name from public.users where id = ${userId}`;
  const name = u?.firstName?.replace(/\s+/g, " ").trim().slice(0, 60) || "Someone";
  const ids = to.map((r) => r.userId);
  await tx`insert into public.notifications (user_id, type, payload)
           select unnest(${ids}::uuid[]), 'night_home_safe_ask', ${tx.json({ planId, askerId: userId, firstName: name })}`;
  return { outcome: "sent", asked: ids.length };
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
            where plan_id = ${planId} and join_approved and state <> 'out' and user_id <> ${userId}
              and not private.is_blocked_between(${userId}::uuid, user_id)`;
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

  nightAskHomeSafe: handler("nightAskHomeSafe", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const r = await askCrewHomeSafe(tx, params.planId, user.userId);
      return { ...r, night: await readNight(tx, params.planId, user.userId) };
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
