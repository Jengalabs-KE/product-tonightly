import type { PlanRequest, PlanRequestInput } from "@tonightly/contracts";
import { activeWindow, defaultDeadline, lastClose, timeOptions, v2 } from "@tonightly/huddle-engine";
import type { Deps } from "../../deps";
import { keycode, linkCode } from "../../lib/crypto";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, EndedLink, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { countingLinkMisses } from "../../lib/link-misses";
import { enqueue } from "../../worker/queue";
import { extendGuestSessions } from "../auth/sessions";
import { latestConsent } from "../consents/routes";
import { canInvite, crewPlanInvitees } from "../crews/routes";
import { CALL_OFF_ON_ITS_PAGE, partiesAreOn } from "../parties/off";
import { addLoopPitch } from "../pitches/routes";
import { calledOffFacts, calledOffLine } from "./called-off";
import { askKeepOrCancel, closePlan, restorePlan } from "./close";
import { enginePlan, isLoop, isOpen, loadPlanState, lockPlanRow, type PlanRow } from "./engine";
import { afterMemberLeaves, forkHandlers, leaveFirstGate, setThenNote } from "./fork";
import { MAX_WINDOW_HOURS, requireSameTime, timeFromEvent } from "./from-item";
import { flowHandlers, setPitchUntil } from "./flow";
import { flattenRequest, keptCard, keptRequest, loadCards, saveRequest } from "./from-request";
import { GUEST_TOKENS_HEADER, moveGuestPlace, ownGuestPlace, tellAddedNameJoined, whosePlace } from "./guest-place";
import { guestAdminHandlers } from "./guests-admin";
import { alertChange, attendees, keepMatchingStillComing, nightFlowHandlers, offerResizeAfterOut } from "./night";
import { askLimitChecks } from "./list";
import { changeWindow, requireSeen, sayItsOn } from "./i-decide";
import { iDecideOf, isIDecide, noVoteHere, requireToldTime } from "./i-decide-state";
import { toldWindow } from "./booked-time";
import { decideLoop, loadLoop, lockLoop, lockOnPlace, openVote, repickLoop, ruledOutWords, settleLoop } from "./loop";
import { moveHandlers } from "./move";
import { bumpVersion, scheduleTimers } from "./lock";
import { repickAskHandlers } from "./repick";
import { membership, readPlanView, requireMember, requireOpen, requireOrganiser, settingsIn } from "./read";
import { applyPreset, applyRepeat, buildRepeatDraft } from "./repeat";
import { answerSlots, clearSlotAnswers, hasSlots, noSlots, slotIdsOf, syncSlots } from "./slots";
import { addConciergePitch, tillyPickHandlers, type ConciergeClaim } from "./tilly-pick";
import { joinLine, leaveLine, positionOf, setSeatLimit, settleSeats, takeOfferedSeat, takeSeatOr } from "./seats";

/** A decided Plan that is still going: invites are still taken. */
const DECIDED_LIVE = ["locked", "booking", "booked"];
/** A plan someone can still join: an open one, and on the group loop a decided one too. */
const takesJoins = (row: PlanRow) => isOpen(row.status) || (isLoop(row) && DECIDED_LIVE.includes(row.status));
const OCCASION_WORDS: Record<string, string> = {
  breakfast: "Breakfast", brunch: "Brunch", lunch: "Lunch", dinner: "Dinner", munchies: "Munchies", drinks: "Drinks",
  coffee: "Coffee", night_out: "A night out", event: "An event", party: "A party", date: "A date", birthday: "A birthday",
  team_outing: "A team outing",
};

function checkWindow(w: { start: string; end: string }, nowMs: number) {
  const s = Date.parse(w.start);
  const e = Date.parse(w.end);
  if (e - s > MAX_WINDOW_HOURS * 3600_000) throw bad(`A time window can be at most ${MAX_WINDOW_HOURS} hours.`);
  if (e <= nowMs) throw bad("The time window is already over.");
}

/** "Fri 7:30pm–10:00pm" in the city's time. */
export function windowWords(start: Date, end: Date, zone: string): string {
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short" }).format(start);
  const t = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(d).replace(" ", "").toLowerCase();
  return `${day} ${t(start)}–${t(end)}`;
}

async function dbNow(tx: Tx): Promise<number> {
  const [r] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  return r!.now;
}

/** After a change that can complete the vote (an answer, a "can't make it", a vote), check the lock. */
export async function queueLockCheck(tx: Tx, planId: string): Promise<void> {
  await enqueue(tx, "plan.check_lock", { planId }, { dedupeKey: `plan.check_lock:${planId}`, priority: 1 });
}

/**
 * After a vote or a new place on a group-loop Plan whose vote has closed: a place may be able to win now
 * (`closeAgain`). Before that nothing is queued, because the Plan's own timers look at it.
 */
export async function queueLateCheck(tx: Tx, planId: string): Promise<void> {
  const [closed] = await tx`select 1 from public.plans where id = ${planId} and settings ->> 'loop' = 'v2' and deadline <= now()`;
  if (closed) await queueLockCheck(tx, planId);
}

/** Sets the deadline the engine's rule gives, unless the organiser chose one. Then the timers. */
async function settleDeadline(tx: Tx, planId: string): Promise<void> {
  const state = await loadPlanState(tx, planId, { forUpdate: true });
  if (isLoop(state.row)) return settleLoop(tx, planId);
  if (state.row.settings.custom_deadline !== true) {
    const d = defaultDeadline({ ...state.plan, deadline: undefined } as typeof state.plan);
    await tx`update public.plans set deadline = ${new Date(d)}, updated_at = now() where id = ${planId}`;
  } else if (state.row.deadline) {
    // The organiser's own deadline still leaves the Plan time to decide before it starts.
    const last = lastClose(state.now, activeWindow(state.plan).start);
    if (last !== undefined && state.row.deadline.getTime() > last)
      await tx`update public.plans set deadline = ${new Date(last)}, updated_at = now() where id = ${planId}`;
  }
  await scheduleTimers(tx, await loadPlanState(tx, planId, { forUpdate: true }));
}

/**
 * Invites `ids` to the Plan. Ids in `crewChecked` come from a whole-Crew Plan and were already checked
 * by `crewPlanInvitees` (active, no block); every other id must pass `canInvite`.
 */
async function insertInvites(tx: Tx, row: Pick<PlanRow, "id" | "maxMembers">, inviter: string, ids: string[],
                             crewChecked: ReadonlySet<string> = new Set()) {
  const [n] = await tx<{ n: number }[]>`select count(*)::int as n from public.plan_members where plan_id = ${row.id}`;
  const fresh = ids.filter((id) => id !== inviter);
  if (n!.n + fresh.length > row.maxMembers) throw new ApiError(409, "plan_full", `A Plan has at most ${row.maxMembers} people.`);
  for (const id of fresh) {
    if (!crewChecked.has(id) && !(await canInvite(tx, inviter, id))) throw bad("You can invite only people you know on Plansy.");
    await tx`delete from public.plan_removals where plan_id = ${row.id} and user_id = ${id}`;
    const added = await tx`insert into public.plan_members (plan_id, user_id, role, state, joined_via)
                           values (${row.id}, ${id}, 'member', 'invited', 'app') on conflict do nothing returning user_id`;
    if (added.length) await tx`insert into public.notifications (user_id, type, payload) values (${id}, 'plan_invite', ${tx.json({ planId: row.id })})`;
  }
  await privateVotingForBigGroups(tx, row.id);
}

/** Groups of more than 12 vote privately (docs/product/04 edge cases). */
async function privateVotingForBigGroups(tx: Tx, planId: string): Promise<void> {
  await tx`update public.plans set settings = settings || '{"open_voting": false}'::jsonb, updated_at = now()
            where id = ${planId} and settings -> 'open_voting' = 'true'::jsonb
              and (select count(*) from public.plan_members m where m.plan_id = ${planId} and m.join_approved) > 12`;
}

/** A keycode no open Plan uses (keycodes are only looked up among open Plans). */
async function freeKeycode(tx: Tx): Promise<string> {
  for (;;) {
    const k = keycode();
    const [used] = await tx`select 1 from public.plans where keycode = ${k} and status in ('draft', 'gathering', 'voting')`;
    if (!used) return k;
  }
}

async function nairobiId(tx: Tx): Promise<string | null> {
  const [c] = await tx<{ id: string }[]>`select id from public.cities where slug = 'nairobi'`;
  return c?.id ?? null;
}

/** A member's No, where the time answers are kept. */
const sayCant = (tx: Tx, planId: string, userId: string) => tx`
  insert into public.plan_availability (plan_id, user_id, answer) values (${planId}, ${userId}, 'cant')
  on conflict (plan_id, user_id) do update set answer = 'cant', ranges = '{}', updated_at = now()`;

/**
 * Makes a plan in one transaction, once for each id its maker gave it: sent again (the answer was
 * lost), it is the plan already made. The lock holds a second send back until the first is in or out.
 * With no id (older clients) every call makes a plan.
 */
const makeOnce = (deps: Deps, userId: string, clientId: string | undefined) => (make: (tx: Tx) => Promise<string>) =>
  deps.db.service(userId, async (tx) => {
    if (clientId === undefined) return make(tx);
    await tx`select pg_advisory_xact_lock(hashtextextended(${`plan:${userId}:${clientId}`}, 0))`;
    const [before] = await tx<{ id: string }[]>`
      select id from public.plans where organiser_id = ${userId} and client_id = ${clientId}`;
    if (before) return before.id;
    const id = await make(tx);
    await tx`update public.plans set client_id = ${clientId} where id = ${id}`;
    return id;
  });

export const planHandlers: Handlers = {
  // T14: start my own plan from this one (plans/fork.ts)
  ...forkHandlers,
  ...guestAdminHandlers,
  ...flowHandlers,
  ...nightFlowHandlers,
  ...moveHandlers, // plg3m1b: "Move to another day" (plans/move.ts)
  ...repickAskHandlers, // plg3s2b: ask for another place, list the asks, Keep
  ...tillyPickHandlers(createLoopPlan), // plg3d: "Let Tilly pick" and its confirm tap

  createPlan: handler("createPlan", async ({ deps, user, body }) => {
    const once = makeOnce(deps, user.userId, body.clientId);
    // pbp62: a plan made from an Ask keeps the request and offers the cards as pitches.
    if (body.request) {
      const request = body.request;
      const id = await once((tx) => createLoopPlan(tx, user.userId, flattenRequest(body), undefined, request));
      return readPlanView(deps, id, user.userId);
    }
    const loop = body.preset !== undefined || body.mode !== undefined || body.shape !== undefined || body.options !== undefined ||
      body.slots !== undefined || body.headCount !== undefined || body.repeatOfPlanId !== undefined;
    if (loop) {
      const id = await once((tx) => createLoopPlan(tx, user.userId, body));
      return readPlanView(deps, id, user.userId);
    }
    // The older flow always has an occasion (the contract needs one unless a preset or a repeat fills it).
    const occasion = body.occasion;
    if (!occasion) throw bad("Say what the plan is for.");
    // The contract needs both unless a request brings them (and a request took the branch above).
    const planDate = body.planDate;
    const proposedWindow = body.proposedWindow;
    if (!planDate || !proposedWindow) throw bad("Say the day and the time window.");
    const planId = await once(async (tx) => {
      const now = await dbNow(tx);
      checkWindow(proposedWindow, now);
      if (body.deadline && Date.parse(body.deadline) <= now) throw bad("The deadline is already over.");
      if (body.deadline && Date.parse(body.deadline) > Date.parse(proposedWindow.start)) throw bad("The deadline must be before the time starts.");
      // Picked people keep the full invite check; the Crew's own members get the Crew check
      // (crewPlanInvitees), and one who fails it is left out rather than failing the Plan.
      let invitees = [...new Set(body.memberIds ?? [])];
      const crewChecked = new Set<string>();
      if (body.crewId) {
        const crew = await crewPlanInvitees(tx, body.crewId, user.userId);
        if (crew === null) throw notFound("No such Crew.");
        if (crew === "link_joiner") throw forbidden("Ask the Crew's owner to start a Plan for everyone, or pick people yourself.");
        for (const id of crew.invite) crewChecked.add(id);
        // A Crew member who failed the Crew check is not invited, also when picked by hand.
        const inCrew = new Set(crew.members);
        invitees = [...new Set([...invitees.filter((id) => !inCrew.has(id)), ...crew.invite])];
      }
      if (body.settings?.openVoting && invitees.filter((i) => i !== user.userId).length + 1 > 12)
        throw new ApiError(409, "conflict", "Groups of more than 12 vote privately.");
      const [me] = await tx<{ cityId: string | null }[]>`select city_id from public.users where id = ${user.userId}`;
      // Suggestions are anonymous by default (docs/product/04 D13); the group can show who pitched.
      const settings = settingsIn({ anonymous_pitches: false, open_voting: false, show_pitched_by: false, tilly_picks: true,
        anyone_with_link: true, approval_needed: false, custom_deadline: !!body.deadline }, body.settings ?? {});
      const [p] = await tx<{ id: string }[]>`
        insert into public.plans (title, crew_id, organiser_id, occasion, city_id, area_id, plan_date, proposed_window,
                                  deadline, settings, link_code, keycode, status)
        values (${body.title ?? null}, ${body.crewId ?? null}, ${user.userId}, ${occasion},
                ${body.cityId ?? me?.cityId ?? (await nairobiId(tx))}, ${body.areaId ?? null}, ${planDate},
                tstzrange(${proposedWindow.start}::timestamptz, ${proposedWindow.end}::timestamptz, '[)'),
                ${body.deadline ?? null}, ${tx.json(settings as never)}, ${linkCode()}, ${await freeKeycode(tx)}, 'gathering')
        returning id`;
      const row = await lockPlanRow(tx, p!.id, true);
      await insertInvites(tx, row, user.userId, invitees.filter((i) => i !== user.userId), crewChecked);
      await settleDeadline(tx, p!.id);
      // The 2020 opening message: "Hey, does Dinner on Friday 7:30–10pm work for you?"
      const words = windowWords(new Date(proposedWindow.start), new Date(proposedWindow.end), row.timeZone ?? "Africa/Nairobi");
      await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
               values (${p!.id}, 'system', 'time_question', ${`Hey, does ${OCCASION_WORDS[occasion] ?? "this"} on ${words} work for you?`})`;
      return p!.id;
    });
    return readPlanView(deps, planId, user.userId);
  }),

  listPlans: handler("listPlans", async ({ deps, user, query }) => {
    const rows = await deps.db.asUser(user.userId, (tx) => tx<
      { id: string; title: string | null; occasion: string; status: string; planDate: string | null; deadline: Date | null; myRole: string; myState: string; memberCount: number; iDecide: boolean }[]
    >`select p.id, p.title, coalesce(p.occasion, 'dinner') as occasion, p.status, to_char(p.plan_date, 'YYYY-MM-DD') as plan_date,
             p.deadline + case when p.extended then interval '30 minutes' else interval '0' end as deadline,
             m.role as my_role, m.state as my_state,
             (select count(*)::int from public.plan_members x where x.plan_id = p.id and x.join_approved) as member_count,
             p.settings -> 'i_decide' is not null as i_decide
        from public.plans p join public.plan_members m on m.plan_id = p.id and m.user_id = ${user.userId}
       where m.join_approved ${query.status ? tx`and p.status = ${query.status}` : tx``}
         ${partiesAreOn(deps) ? tx`` : tx`and p.kind = 'plan'`}
       order by p.plan_date desc nulls last, p.created_at desc limit 100`);
    return { plans: rows.map(({ iDecide, ...r }) => ({ ...r, deadline: iso(r.deadline), ...(iDecide ? { iDecide } : {}) })) as never };
  }),

  getPlan: handler("getPlan", ({ deps, user, params }) => readPlanView(deps, params.planId, user.userId)),

  repeatDraft: handler("repeatDraft", ({ deps, user, params }) =>
    deps.db.service(user.userId, (tx) => buildRepeatDraft(tx, params.planId, user.userId))),

  updatePlan: handler("updatePlan", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      const loopOnly = body.mode !== undefined || body.slots !== undefined || body.headCount !== undefined || body.lock || body.repick ||
        body.pitchUntil !== undefined;
      if (loopOnly && !isLoop(row)) {
        await requireMember(tx, row.id, user.userId);
        throw bad("Modes, slots, the head count, \"Just pick\" and re-pick are for group-loop Plans only.");
      }
      // Lock and re-pick are for the organiser or co-organiser (checked by the engine's rules).
      if (body.lock) {
        await requireMember(tx, row.id, user.userId);
        // plan/25: the app's lock buttons are "It's on" here. There is one place to lock on.
        if (isIDecide(row)) return sayItsOn(tx, row.id, user.userId);
        await lockOnPlace(tx, row.id, user.userId, body.lock.pitchId, body.lock.how);
        return;
      }
      if (body.repick) {
        await requireMember(tx, row.id, user.userId);
        await repickLoop(tx, row.id, user.userId, body.repick.pitchId);
        return;
      }
      await requireOrganiser(tx, row, user.userId);
      if (isIDecide(row)) {
        if (body.mode !== undefined || body.slots !== undefined || body.deadline !== undefined || body.pitchUntil !== undefined) noVoteHere(row);
        if (body.proposedWindow) {
          // The rest of this handler would write back the row it read before the change.
          if (Object.keys(body).length > 1) throw bad("Change the time on its own.");
          checkWindow(body.proposedWindow, await dbNow(tx));
          return changeWindow(tx, row, user.userId, body.proposedWindow);
        }
      }
      if (body.thenNote !== undefined) {
        // R9: the "then:" line can be set or cleared after the lock too, so it is handled before the open check.
        await setThenNote(tx, row, body.thenNote);
        if (Object.keys(body).length === 1) return;
      }
      if (body.seatLimit !== undefined) {
        // T36: "Most people" can change until the night, also after the lock (a table or tickets for N).
        if (["cancelled", "expired", "happened"].includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
        await setSeatLimit(tx, row.id, body.seatLimit, row.maxMembers);
        await bumpVersion(tx, row.id);
        const rest = Object.keys(body).filter((k) => k !== "seatLimit" && k !== "thenNote");
        if (rest.length === 0) return;
      }
      requireOpen(row);
      // pbp63: a plan made from an event keeps the event's date and time.
      if (body.proposedWindow) requireSameTime(row, body.proposedWindow);
      // "More options" first, so "join and pitch until" sent with it applies to the open vote (ps34, F20).
      if (body.mode === "open" && body.pitchUntil) {
        await openVote(tx, row.id, user.userId);
        row.mode = "open";
      }
      if (body.pitchUntil !== undefined) await setPitchUntil(tx, row, body.pitchUntil, user.userId);
      if (body.slots) await setSlots(tx, row, body.slots, await dbNow(tx));
      if (body.headCount !== undefined) {
        await tx`update public.plans set head_count = ${body.headCount}, updated_at = now() where id = ${row.id}`;
        await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
                 values (${row.id}, 'head_count', ${user.userId}, ${body.headCount === null ? "Head count: everyone who is in." : `Head count: ${body.headCount}.`})`;
      }
      const now = await dbNow(tx);
      if (body.proposedWindow) checkWindow(body.proposedWindow, now);
      if (body.deadline) {
        if (Date.parse(body.deadline) <= now) throw bad("The deadline is already over.");
        const start = body.proposedWindow?.start ?? row.aStart?.toISOString() ?? row.wStart?.toISOString();
        if (start && Date.parse(body.deadline) > Date.parse(start)) throw bad("The deadline must be before the time starts.");
      }
      let settings = row.settings;
      if (body.settings?.openVoting === true && row.settings.open_voting !== true) {
        // Votes cast in private stay private (B08 open item 12), and big groups vote privately (docs/product/04).
        const [v] = await tx<{ n: number; members: number }[]>`
          select (select count(*)::int from public.votes where plan_id = ${row.id}) as n,
                 (select count(*)::int from public.plan_members where plan_id = ${row.id} and join_approved) as members`;
        if (v!.n > 0) throw new ApiError(409, "conflict", "Votes already cast in private stay private. Open voting can only be turned on before anyone votes.");
        if (v!.members > 12) throw new ApiError(409, "conflict", "Groups of more than 12 vote privately.");
      }
      const revealsPitchers = (body.settings?.showPitchedBy === true && row.settings.show_pitched_by !== true) ||
        (body.settings?.anonymousPitches === false && row.settings.anonymous_pitches === true);
      if (revealsPitchers) {
        // Pitches made anonymously stay anonymous (docs/product/04 D13), like private votes.
        const [p] = await tx<{ n: number }[]>`select count(*)::int as n from public.pitches where plan_id = ${row.id}`;
        if (p!.n > 0) throw new ApiError(409, "conflict", "Pitches made without names stay without names. Show who pitched only before anyone pitches.");
      }
      if (body.settings) settings = settingsIn(settings, body.settings);
      if (body.deadline) settings = { ...settings, custom_deadline: true };
      await tx`update public.plans set
                 title = ${body.title !== undefined ? body.title : row.title},
                 occasion = ${body.occasion ?? row.occasion},
                 area_id = ${body.areaId !== undefined ? body.areaId : row.areaId},
                 proposed_window = ${body.proposedWindow ? tx`tstzrange(${body.proposedWindow.start}::timestamptz, ${body.proposedWindow.end}::timestamptz, '[)')` : tx`proposed_window`},
                 deadline = ${body.deadline ?? row.deadline},
                 settings = ${tx.json(settings as never)},
                 updated_at = now()
               where id = ${row.id}`;
      if (body.deadline || body.proposedWindow || body.settings || body.slots || body.headCount !== undefined) {
        await bumpVersion(tx, row.id);
        await settleDeadline(tx, row.id);
      }
      // T37: a new time reaches the people Going and Maybe (not the organiser who changed it). Once a
      // time is agreed that is the time people see, so the change is measured against it.
      if (body.proposedWindow && timeMoved(row.aStart ?? row.wStart, row.aEnd ?? row.wEnd, body.proposedWindow)) {
        await alertChange(tx, row.id, "time", user.userId);
      }
      if (body.mode === "open" && !body.pitchUntil) await openVote(tx, row.id, user.userId);
      else if (body.pitchUntil !== undefined) await settleLoop(tx, row.id);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),

  confirmWindow: handler("confirmWindow", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireOrganiser(tx, row, user.userId);
      requireOpen(row);
      requireSameTime(row, body);
      checkWindow(body, await dbNow(tx));
      if (isIDecide(row)) return changeWindow(tx, row, user.userId, body);
      await tx`update public.plans set agreed_window = tstzrange(${body.start}::timestamptz, ${body.end}::timestamptz, '[)'), updated_at = now()
                where id = ${row.id}`;
      await bumpVersion(tx, row.id);
      await settleDeadline(tx, row.id);
      // T37: the first agreed time is the answer people waited for; only a change to it is news.
      if (row.aStart && timeMoved(row.aStart, row.aEnd, body)) await alertChange(tx, row.id, "time", user.userId);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),

  cancelPlan: handler("cancelPlan", async ({ deps, user, params }) => {
    const toSend = await deps.db.service(user.userId, (tx) => closePlan(tx, params.planId, user.userId));
    const view = await readPlanView(deps, params.planId, user.userId);
    return toSend ? { ...view, toSend } : view;
  }),

  restorePlan: handler("restorePlan", async ({ deps, user, params }) => {
    const restored = await deps.db.service(user.userId, (tx) => restorePlan(tx, params.planId, user.userId));
    return { ...(await readPlanView(deps, params.planId, user.userId)), restored: restored as never };
  }),

  // Share link ------------------------------------------------------------------------------------

  planPreview: handler("planPreview", ({ deps, params, ip, auth }) => countingLinkMisses(deps.limiter, ip, async () => {
    const [p] = await deps.db.service(null, (tx) => tx<
      { blocked: boolean; title: string | null; occasion: string | null; planDate: string | null; wStart: Date | null; wEnd: Date | null; status: string; settings: Record<string, unknown>; maxMembers: number; organiserFirstName: string | null; memberCount: number }[]
    >`select private.is_blocked_between(p.organiser_id, ${auth?.userId ?? null}::uuid)
               and not exists (select 1 from public.plan_members me where me.plan_id = p.id and me.user_id = ${auth?.userId ?? null}::uuid and me.join_approved) as blocked,
             p.title, p.occasion, to_char(p.plan_date, 'YYYY-MM-DD') as plan_date,
             lower(${toldWindow(tx, "p")}) as w_start, upper(${toldWindow(tx, "p")}) as w_end, p.status, p.settings, p.max_members, case when u.deleted_at is null then u.first_name end as organiser_first_name,
             (select count(*)::int from public.plan_members m where m.plan_id = p.id) as member_count
        from public.plans p left join public.users u on u.id = p.organiser_id
       where p.link_code = ${params.linkCode} and p.kind = 'plan'`);
    // A link stops working when the Plan ends (docs/product/04 step 2).
    // A switched-off link shows nothing, like an expired one.
    if (!p) throw notFound("This link has expired.");
    // Across a block the page says what joining would say, so the two never disagree. Somebody still in the Plan reads it.
    if (p.blocked) throw new EndedLink(404, "not_found", "This link has expired.");
    if (p.status === "cancelled" && p.settings.anyone_with_link !== false) throw new EndedLink(404, "not_found", "This plan was called off.");
    if (["expired", "happened"].includes(p.status) || p.settings.anyone_with_link === false) throw new EndedLink(404, "not_found", "This link has expired.");
    const linkOn = true;
    return {
      title: p.title,
      occasion: (p.occasion ?? "dinner") as never,
      planDate: p.planDate,
      proposedWindow: p.wStart && p.wEnd ? { start: isoReq(p.wStart), end: isoReq(p.wEnd) } : null,
      // plan/25: on an "I decide" link only when the organiser agreed.
      organiserFirstName: iDecideOf(p)?.show_name === false ? null : p.organiserFirstName,
      memberCount: p.memberCount,
      status: p.status as never,
      joinable: linkOn && (isOpen(p.status) || (isLoop(p) && ["locked", "booking", "booked"].includes(p.status))) &&
        p.memberCount < p.maxMembers,
      approvalNeeded: p.settings.approval_needed === true,
    };
  })),

  joinPlan: handler("joinPlan", async ({ deps, user, body, c }) => {
    // A keycode has 6 letters, so guesses are limited on their own.
    if ("keycode" in body) await deps.limiter.hit([{ name: "join.keycode.hour", windowSeconds: 3600, max: 20 }], `user:${user.userId}`);
    return deps.db.service(user.userId, async (tx) => {
      const [found] = "keycode" in body
        ? await tx<{ id: string }[]>`select id from public.plans where keycode = ${body.keycode} and kind = 'plan'
                                       and (status in ('draft', 'gathering', 'voting') or (status = 'cancelled' and settings->>'loop' = 'v2'))
                                     order by (status = 'cancelled'), created_at desc limit 1`
        : await tx<{ id: string }[]>`select id from public.plans where link_code = ${body.linkCode} and kind = 'plan'`;
      if (!found) throw notFound("That code doesn't match an open Plan.");
      const row = await lockPlanRow(tx, found.id, true);
      const existing = await membership(tx, row.id, user.userId);
      const tokens = c.req.header(GUEST_TOKENS_HEADER);
      // Someone still waiting to be let in to a called-off Plan is told it is off, like anyone not on it.
      if (existing && (existing.joinApproved || row.status !== "cancelled" || body.answer === "out")) {
        // Someone the organiser added who also said "I'm in" from the link: their guest place becomes this one.
        const own = existing.joinApproved && takesJoins(row) ? await ownGuestPlace(tx, row.id, tokens) : null;
        if (own && !body.guestPlace)
          return { planId: row.id, joinApproved: true, state: existing.state, guestPlaceQuestion: whosePlace(own) };
        // A No from someone who waits to be let in: the request goes, or letting them in would count them as coming.
        if (!existing.joinApproved && body.answer === "out") {
          await tx`delete from public.plan_members where plan_id = ${row.id} and user_id = ${user.userId} and not join_approved`;
          return { planId: row.id, joinApproved: false, state: "out" as const, notOnPlan: "request_withdrawn" as const };
        }
        if (!own || body.guestPlace !== "mine") return { planId: row.id, joinApproved: existing.joinApproved, state: existing.state };
        if (own.addedByOrganiser) {
          await tellAddedNameJoined(tx, row, user.userId, own);
          return { planId: row.id, joinApproved: true, state: existing.state, addedName: { firstName: own.firstName } };
        }
        // Their own "can't" as a member stands when they only move the place; a No now is saved by the page next.
        // With no answer as a member yet, the "can't" they gave as a guest is theirs. Someone waiting in line for a
        // seat reads as "invited" too, but has said yes: that stands.
        const guestCant = body.answer === "keep" && existing.state === "invited" && own.state === "out"
          && (await positionOf(tx, row.id, { userId: user.userId })) === null;
        const cant = body.answer === "out" || guestCant || (body.answer === "keep" && existing.state === "out");
        if (cant) await offerResizeAfterOut(tx, row, own.id);
        const { foodNeedsMoved } = await moveGuestPlace(tx, row.id, user.userId, own, existing.state === "in" || cant);
        if (own.state === "in" && existing.state !== "in" && !cant)
          await tx`update public.plan_members set state = 'in', updated_at = now(),
                          answered_at = coalesce(answered_at, ${body.answer === "keep" ? own.answeredAt : tx`now()`})
                    where plan_id = ${row.id} and user_id = ${user.userId}`;
        if (guestCant) {
          await tx`update public.plan_members set state = 'out', answered_at = ${own.answeredAt}, updated_at = now()
                    where plan_id = ${row.id} and user_id = ${user.userId}`;
          await sayCant(tx, row.id, user.userId);
        }
        await settleSeats(tx, row.id);
        const now = (await membership(tx, row.id, user.userId))!;
        const line = await positionOf(tx, row.id, { userId: user.userId });
        return { planId: row.id, joinApproved: true, state: now.state, ...(line ? { waitingPosition: line.position } : {}),
          guestPlace: { sentAt: own.sentAt, foodNeedsMoved } };
      }
      // Called off is said as that, also once its time has passed.
      if (row.status !== "cancelled") await requireToldTime(tx, row);
      // Group loop: a late joiner lands on the decided card with one tap in, and an RSVP plan is
      // locked from the start (04 step 8, plan/12 1.1). The vote stays closed.
      const off = row.status === "cancelled" ? await calledOffFacts(tx, row.id) : null;
      if (off && !off.readable) throw notFound("keycode" in body ? "That code doesn't match an open Plan." : "This link has expired.");
      if (!off && !takesJoins(row)) throw new ApiError(409, "plan_closed", "This Plan is already decided. Ask the organiser.");
      if (row.settings.anyone_with_link === false) throw forbidden("This Plan's link is switched off. Ask the organiser to add you.");
      const [removed] = await tx`select 1 from public.plan_removals where plan_id = ${row.id} and user_id = ${user.userId}`;
      if (removed) throw forbidden("The organiser took you off this Plan. Ask them to add you again.");
      if (row.organiserId) {
        const [b] = await tx<{ blocked: boolean }[]>`select private.is_blocked_between(${row.organiserId}::uuid, ${user.userId}::uuid) as blocked`;
        // The words of a wrong code, or of a link that ended: never words that only a block can give.
        if (b?.blocked) throw notFound("keycode" in body ? "That code doesn't match an open Plan." : "This link has expired.");
      }
      // Said only to someone the open Plan would have let in or shown: after the link, removal and block checks.
      if (off) throw new ApiError(409, "plan_closed", calledOffLine(off.by));
      const [n] = await tx<{ n: number }[]>`select count(*)::int as n from public.plan_members where plan_id = ${row.id}`;
      // plan/25: a No needs no room.
      if (n!.n >= row.maxMembers && !(body.answer === "out" && isIDecide(row)))
        throw new ApiError(409, "plan_full", `This Plan is full (${row.maxMembers} people).`);
      // The guest place this browser holds on this plan (guest-place.ts). Whose it is, only the person can say:
      // asked before anything changes, and theirs only on a yes.
      const held = await ownGuestPlace(tx, row.id, tokens);
      if (held && !body.guestPlace)
        return { planId: row.id, joinApproved: false, state: "invited" as const, guestPlaceQuestion: whosePlace(held) };
      const mine = body.guestPlace === "mine" ? held : null;
      // A name the organiser added stays theirs: the person joins as anyone new does.
      const own = mine?.addedByOrganiser ? null : mine;
      const added = mine?.addedByOrganiser ? mine : null;
      const addedName = added ? { addedName: { firstName: added.firstName } } : {};
      const notOn = (why: "nothing_to_cancel" | "no_guest_place") => ({ planId: row.id, joinApproved: false, state: "out" as const, notOnPlan: why, ...addedName });
      if (body.answer === "keep" && !own) return notOn("no_guest_place");
      // A guest who is on the plan already does not wait to be let in again.
      const approved = row.settings.approval_needed !== true || own !== null;
      // A No is never a request to join: approving it would count them as coming.
      if (body.answer === "out" && !approved) return notOn("nothing_to_cancel");
      const state = body.answer === "out" ? "out" : body.answer === "keep" ? own!.state : "in";
      // T14: a fork of a Plan this person is in asks "Leave the first plan?" before anything changes.
      // It comes after every refusal above, so a refused join never costs them their place in the first Plan.
      const gate = state === "out" ? {} : await leaveFirstGate(tx, row, user.userId, body.leaveFirst, !approved);
      if (gate.ask) return { planId: row.id, joinApproved: false, state: "invited" as const, leaveFirstQuestion: gate.ask };
      if (added) await tellAddedNameJoined(tx, row, user.userId, added);
      const via = "keycode" in body ? "keycode" : "link";
      const add = (t: Tx, state: "in" | "invited" | "out") => t`
        insert into public.plan_members (plan_id, user_id, role, state, joined_via, join_approved)
        values (${row.id}, ${user.userId}, 'member', ${state}, ${via}, ${approved})`;
      let moved: { guestPlace?: { sentAt: number; foodNeedsMoved: boolean }; addedName?: { firstName: string } } = addedName;
      let seated: boolean;
      if (own) {
        // On a decided plan their No is somebody dropping out: the organiser is offered the smaller table.
        if (state === "out") await offerResizeAfterOut(tx, row, own.id);
        // The member first, then what the guest said, then the seat: a guest who was going keeps theirs.
        await add(tx, state === "out" ? "out" : "invited");
        moved = { guestPlace: { sentAt: own.sentAt, ...(await moveGuestPlace(tx, row.id, user.userId, own, state === "out")) } };
      }
      if (state !== "in") {
        // A No, or a guest place moved as it stood: nobody becomes going here.
        if (!own) await add(tx, state);
        if (state === "out") await sayCant(tx, row.id, user.userId);
        await tx`update public.plan_members set answered_at = ${body.answer === "keep" ? own!.answeredAt : tx`now()`}
                  where plan_id = ${row.id} and user_id = ${user.userId}`;
        await settleSeats(tx, row.id);
        await privateVotingForBigGroups(tx, row.id);
        if (user.kind === "guest") await extendGuestSessions(tx, deps, user.userId);
        const line = await positionOf(tx, row.id, { userId: user.userId });
        return { planId: row.id, joinApproved: true, state, ...(line ? { waitingPosition: line.position } : {}), ...moved };
      }
      if (own) {
        seated = await takeSeatOr(tx, (sp) => sp`update public.plan_members set state = 'in', updated_at = now(),
                                                          answered_at = ${body.answer === "keep" ? own.answeredAt : sp`now()`}
                                                  where plan_id = ${row.id} and user_id = ${user.userId}`);
      } else seated = await takeSeatOr(tx, (sp) => add(sp, "in"));
      // T36: with its most people going, the joiner is added and waits in line for a seat.
      if (!seated) {
        if (!own) await add(tx, "invited");
        const waitingPosition = await joinLine(tx, row.id, { userId: user.userId });
        await privateVotingForBigGroups(tx, row.id);
        if (user.kind === "guest") await extendGuestSessions(tx, deps, user.userId);
        return { planId: row.id, joinApproved: approved, state: "invited" as const, waitingPosition, ...moved };
      }
      if (!approved && row.organiserId)
        await tx`insert into public.notifications (user_id, type, payload) values (${row.organiserId}, 'plan_join_request', ${tx.json({ planId: row.id, userId: user.userId })})`;
      if (approved) await privateVotingForBigGroups(tx, row.id);
      if (user.kind === "guest") await extendGuestSessions(tx, deps, user.userId);
      return { planId: row.id, joinApproved: approved, state: "in" as const, ...moved };
    });
  }),

  // Members -------------------------------------------------------------------------------------

  addPlanMembers: handler("addPlanMembers", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireOrganiser(tx, row, user.userId);
      // Invite later (F19): also once it is decided and until the night, like a late joiner by the link.
      if (!isOpen(row.status) && !DECIDED_LIVE.includes(row.status))
        throw new ApiError(409, "plan_closed", "This Plan is closed. Start a new one to invite people.");
      await insertInvites(tx, row, user.userId, [...new Set(body.userIds)]);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),

  approveMember: handler("approveMember", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireOrganiser(tx, row, user.userId);
      // Tapped again after an answer that got lost: the same answer, and no second "you're in".
      const [was] = await tx<{ joinApproved: boolean }[]>`select join_approved from public.plan_members where plan_id = ${row.id} and user_id = ${params.userId}`;
      let rows: readonly unknown[] = [];
      const seated = await takeSeatOr(tx, async (sp) => {
        rows = await sp`update public.plan_members set join_approved = true, updated_at = now()
                         where plan_id = ${row.id} and user_id = ${params.userId} returning user_id`;
      });
      if (!seated) {
        // T36: let in, but with its most people going they wait in line for a seat.
        rows = await tx`update public.plan_members set join_approved = true, state = 'invited', updated_at = now()
                         where plan_id = ${row.id} and user_id = ${params.userId} returning user_id`;
        if (rows.length > 0) await joinLine(tx, row.id, { userId: params.userId });
      }
      if (rows.length === 0) throw notFound("They haven't asked to join.");
      await privateVotingForBigGroups(tx, row.id);
      if (!was?.joinApproved)
        await tx`insert into public.notifications (user_id, type, payload) values (${params.userId}, 'plan_join_approved', ${tx.json({ planId: row.id })})`;
    });
    const view = await readPlanView(deps, params.planId, user.userId);
    const member = view.plan.members.find((m) => m.userId === params.userId);
    if (!member) throw notFound("They haven't asked to join.");
    return { member };
  }),

  removeMember: handler("removeMember", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      const me = await membership(tx, row.id, user.userId);
      if (!me) throw notFound("No such Plan.");
      const self = params.userId === user.userId;
      if (!self && row.organiserId !== user.userId) throw forbidden("Only the organiser can remove people.");
      // A party's guests are not plan members, so its host leaving would end it with no guest told.
      if (self && row.kind === "party" && row.organiserId === user.userId) throw new ApiError(409, "conflict", CALL_OFF_ON_ITS_PAGE);
      const before = await attendees(tx, row.id);
      const removed = await tx<{ role: string }[]>`
        delete from public.plan_members where plan_id = ${row.id} and user_id = ${params.userId} returning role`;
      if (removed.length === 0) throw notFound("They're not in this Plan.");
      if (!self) {
        await tx`insert into public.plan_removals (plan_id, user_id, removed_by) values (${row.id}, ${params.userId}, ${user.userId})
                 on conflict (plan_id, user_id) do update set removed_by = excluded.removed_by, updated_at = now()`;
      }
      // Pitches, the organiser hand-over and the lock check: plans/fork.ts (also used by "Leave the first plan?").
      await afterMemberLeaves(tx, row, params.userId, before);
      await settleSeats(tx, row.id);
    });
    return { ok: true as const };
  }),

  setMyState: handler("setMyState", async ({ deps, user, params, body }) => {
    let waitingPosition: number | null = null;
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      const was = await requireMember(tx, row.id, user.userId);
      if (["cancelled", "expired", "happened"].includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      await requireToldTime(tx, row);
      // plan/25: a tap on a page that still shows the old time or place is not an answer to the new one.
      if (isIDecide(row)) requireSeen(row, body.rev);
      // ps34 (T35): Can't after the lock drops the head count and offers the organiser a resize.
      if (body.state === "out" && was.state !== "out" && isLoop(row)) await offerResizeAfterOut(tx, row, user.userId);
      // T36: "I'm in" on a plan with its most people going puts you in line instead; you keep your answer.
      const seated = await takeSeatOr(tx, (sp) => sp`update public.plan_members set state = ${body.state}, answered_at = ${isIDecide(row) ? sp`clock_timestamp()` : sp`coalesce(answered_at, now())`}, updated_at = now()
                where plan_id = ${row.id} and user_id = ${user.userId}`);
      if (!seated) {
        // Waiting in line for "I'm in": an old "No" to "Still coming?" no longer holds.
        await keepMatchingStillComing(tx, row.id, { userId: user.userId }, "in");
        waitingPosition = await joinLine(tx, row.id, { userId: user.userId });
        return;
      }
      await keepMatchingStillComing(tx, row.id, { userId: user.userId }, body.state);
      // Can't go: out of the line too. A seat given up goes to the next in line.
      if (body.state === "out") await leaveLine(tx, row.id, { userId: user.userId });
      if (was.state === "in" && body.state !== "in") await settleSeats(tx, row.id);
      if (body.state === "out") {
        await tx`insert into public.plan_availability (plan_id, user_id, answer) values (${row.id}, ${user.userId}, 'cant')
                 on conflict (plan_id, user_id) do update set answer = 'cant', ranges = '{}', updated_at = now()`;
      } else {
        await tx`update public.plan_availability set answer = 'works', ranges = '{}', updated_at = now()
                  where plan_id = ${row.id} and user_id = ${user.userId} and answer = 'cant'`;
      }
      if (isOpen(row.status)) await queueLockCheck(tx, row.id);
      if (body.state === "out") await askKeepOrCancel(tx, row);
    });
    const view = await readPlanView(deps, params.planId, user.userId);
    return { member: view.plan.members.find((m) => m.userId === user.userId)!, ...(waitingPosition ? { waitingPosition } : {}) };
  }),

  // "Most people" and the line (T36) -------------------------------------------------------------

  takePlanSeat: handler("takePlanSeat", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireMember(tx, row.id, user.userId);
      if (["cancelled", "expired", "happened"].includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      await requireToldTime(tx, row);
      await takeOfferedSeat(tx, row.id, { userId: user.userId });
      await bumpVersion(tx, row.id);
      if (isOpen(row.status)) await queueLockCheck(tx, row.id);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),

  leavePlanLine: handler("leavePlanLine", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireMember(tx, row.id, user.userId);
      if (!(await leaveLine(tx, row.id, { userId: user.userId }))) throw notFound("You're not in line for this plan.");
      // A seat offered and turned down goes to the next in line.
      await settleSeats(tx, row.id);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),

  // Availability --------------------------------------------------------------------------------

  putAvailability: handler("putAvailability", async ({ deps, user, params, body }) => {
    const ranges = body.answer === "other_time" ? (body.ranges ?? []) : [];
    const saved = await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireMember(tx, row.id, user.userId);
      requireOpen(row);
      await requireToldTime(tx, row);
      if (isIDecide(row)) requireSeen(row, body.rev);
      // Shapes B and C: the slots that work. Any other shape has none to answer.
      const slotPlan = isLoop(row) && hasSlots(row.shape);
      if (body.slotIds !== undefined && !slotPlan) throw noSlots();
      const [a] = await tx<{ answer: "works" | "other_time" | "cant"; ranges: { s: string; e: string }[] }[]>`
        insert into public.plan_availability (plan_id, user_id, answer, ranges)
        values (${row.id}, ${user.userId}, ${body.answer},
                (select coalesce(array_agg(tstzrange((r ->> 'start')::timestamptz, (r ->> 'end')::timestamptz, '[)')), '{}')
                   from jsonb_array_elements(${tx.json(ranges)}::jsonb) r))
        on conflict (plan_id, user_id) do update set answer = excluded.answer, ranges = excluded.ranges, updated_at = now()
        returning answer, coalesce((select json_agg(json_build_object('s', lower(x), 'e', upper(x))) from unnest(ranges) x), '[]') as ranges`;
      await tx`update public.plan_members set answered_at = now(),
                 state = case when ${body.answer} = 'cant' then 'out' when state = 'out' or state = 'invited' then 'in' else state end,
                 updated_at = now()
               where plan_id = ${row.id} and user_id = ${user.userId}`;
      let slotIds: string[] | undefined;
      if (slotPlan) {
        const who = { userId: user.userId };
        if (body.answer === "cant") await clearSlotAnswers(tx, row.id, who);
        else if (body.slotIds !== undefined) await answerSlots(tx, row.id, who, body.slotIds);
        slotIds = await slotIdsOf(tx, row.id, who);
      }
      await queueLockCheck(tx, row.id);
      if (body.answer === "cant") await askKeepOrCancel(tx, row);
      return { ...a!, slotIds };
    });
    return {
      availability: {
        userId: user.userId,
        answer: saved.answer,
        ranges: saved.ranges.map((r) => ({ start: isoReq(r.s), end: isoReq(r.e) })),
        ...(saved.slotIds ? { slotIds: saved.slotIds } : {}),
      },
    };
  }),

  listAvailability: handler("listAvailability", async ({ deps, user, params }) => {
    const answers = await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
      return tx<{ userId: string; answer: "works" | "other_time" | "cant"; ranges: { s: string; e: string }[] }[]>`
        select user_id, answer, coalesce((select json_agg(json_build_object('s', lower(x), 'e', upper(x))) from unnest(ranges) x), '[]') as ranges
          from public.plan_availability where plan_id = ${params.planId} order by created_at`;
    });
    const { options, mySlotIds } = await deps.db.service(user.userId, async (tx) => {
      const state = await loadPlanState(tx, params.planId);
      // The slots you tapped: yours only, never anyone else's.
      const mine = isLoop(state.row) && hasSlots(state.row.shape) ? await slotIdsOf(tx, params.planId, { userId: user.userId }) : undefined;
      return { options: timeOptions(state.plan).slice(0, 5), mySlotIds: mine };
    });
    return {
      answers: answers.map((a) => ({ userId: a.userId, answer: a.answer, ranges: a.ranges.map((r) => ({ start: isoReq(r.s), end: isoReq(r.e) })) })),
      options: options.map((o) => ({
        range: { start: new Date(o.range.start).toISOString(), end: new Date(o.range.end).toISOString() },
        available: o.available,
        missing: o.missing,
      })),
      ...(mySlotIds ? { mySlotIds } : {}),
    };
  }),

  // Private needs: owner only, read and written as the owner -----------------------------------------

  putNeeds: handler("putNeeds", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, false);
      await requireMember(tx, row.id, user.userId);
      requireOpen(row);
      // Changes after the lock are ignored for this Plan (docs/product/04 edge cases).
    });
    const needs = await deps.db.service(user.userId, async (tx) => {
      // The Plan row is locked while the cap is written and the ask is made, so two calls at once cannot write two asks.
      await lockPlanRow(tx, params.planId, true);
      // The consent is read in the write's own transaction, so a withdrawal in between cannot slip past.
      if (body.startPoint) {
        // A point is location data: it needs the location consent (Kenya Data Protection Act 2019).
        const consent = await latestConsent(tx, user.userId, "location");
        if (!consent?.granted)
          throw new ApiError(403, "consent_needed", "Say yes to sharing your location first, or pick an area instead.");
      }
      if ((body.diet && body.diet.length) || (body.allergies && body.allergies.length)) {
        // Food needs and allergies are sensitive data: kept only with the person's say (Kenya Data Protection Act 2019).
        const consent = await latestConsent(tx, user.userId, "sensitive_profile");
        if (!consent?.granted)
          throw new ApiError(403, "consent_needed", "Say yes to keeping your allergies and diet first (sensitive_profile).");
      }
      // Each limit is its own answer, and only the fields that were sent are written. A field that was never sent stays
      // null ("use my profile", read when the Plan is checked), so one edit never wipes the others, a profile allergy
      // added later still applies, and a value a withdrawal just cleared is never written back. Only a field sent
      // explicitly, even empty, overrides.
      const sent = {
        cap: body.budgetCapMinor !== undefined,
        currency: body.currency !== undefined,
        notTonight: body.notTonight != null,
        startArea: body.startAreaId !== undefined,
        startPoint: body.startPoint !== undefined,
        diet: body.diet != null,
        allergies: body.allergies != null,
        cantTravel: body.cantTravelAreaIds != null,
      };
      const point = body.startPoint ?? null;
      await tx`insert into public.plan_private_needs as n (plan_id, user_id, budget_cap_minor, currency, not_tonight, start_area_id, start_point,
                                                           diet, allergies, cant_travel_areas, budget_cap_set)
               values (${params.planId}, ${user.userId}, ${body.budgetCapMinor ?? null}, ${body.currency ?? null}, ${body.notTonight ?? []}, ${body.startAreaId ?? null},
                       ${point ? tx`extensions.st_setsrid(extensions.st_makepoint(${point.lng}, ${point.lat}), 4326)::extensions.geography` : null},
                       ${body.diet ?? null}, ${body.allergies ?? null}, ${body.cantTravelAreaIds ?? null}, ${sent.cap})
               on conflict (plan_id, user_id) do update set
                 budget_cap_minor = case when ${sent.cap} then excluded.budget_cap_minor else n.budget_cap_minor end,
                 budget_cap_set = n.budget_cap_set or excluded.budget_cap_set,
                 currency = case when ${sent.currency} then excluded.currency else n.currency end,
                 not_tonight = case when ${sent.notTonight} then excluded.not_tonight else n.not_tonight end,
                 start_area_id = case when ${sent.startArea} then excluded.start_area_id else n.start_area_id end,
                 start_point = case when ${sent.startPoint} then excluded.start_point else n.start_point end,
                 diet = case when ${sent.diet} then excluded.diet else n.diet end,
                 allergies = case when ${sent.allergies} then excluded.allergies else n.allergies end,
                 cant_travel_areas = case when ${sent.cantTravel} then excluded.cant_travel_areas else n.cant_travel_areas end,
                 updated_at = now()`;
      // A cap set on a list that is already full of places it hides: ask that person, privately (plan/12 1.5).
      await askLimitChecks(tx, params.planId);
      return true;
    });
    void needs;
    return { needs: await readOwnNeeds(deps, params.planId, user.userId), prefill: await readPrefill(deps, user.userId) };
  }),

  getNeeds: handler("getNeeds", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, (tx) => requireMember(tx, params.planId, user.userId));
    return { needs: await readOwnNeeds(deps, params.planId, user.userId), prefill: await readPrefill(deps, user.userId) };
  }),

  deleteNeeds: handler("deleteNeeds", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      await tx`delete from public.plan_private_needs where plan_id = ${params.planId} and user_id = ${user.userId}`;
    });
    return { ok: true as const };
  }),
};

type CreateBody = Parameters<NonNullable<typeof planHandlers.createPlan>>[0]["body"];

/**
 * A group-loop Plan (plan/12 T1). Simple mode and shape A unless asked otherwise. The options,
 * slots and head count may come with it ("use these 3"); a shape D Plan is locked at once on its
 * one place (`organiser_pick`). The cutoff is K1 unless the organiser set one.
 *
 * `concierge` (plg3d, only from the "Let Tilly pick" confirm tap, after its token was checked): the
 * one place is Tilly's pitch, the plan gets the token's id, and the lock reason is `concierge_pick`
 * with the line "Plansy's pick, confirmed by <first name>." `iDecide` (plan/25): the organiser asks about
 * this one place and decides alone; see i-decide.ts. The place is checked against everyone's
 * limits here, at the tap, exactly as a place the organiser picked is.
 */
export async function createLoopPlan(
  tx: Tx,
  userId: string,
  input: CreateBody,
  concierge?: ConciergeClaim,
  request?: PlanRequestInput,
  iDecide?: { showName: boolean },
): Promise<string> {
  // The preset fills mode, shape and (Dinner, Drinks) the occasion; then "same as last time" fills
  // what is still left out from the old Plan (T15). Whatever the caller sent wins over both.
  const { body, repeatOfPlanId } = await applyRepeat(tx, userId, applyPreset(input));
  const occasion = body.occasion;
  if (!occasion) throw bad("Say what the plan is for.");
  // The contract needs both unless a request brings them; a request is flattened into them before this.
  if (!body.planDate || !body.proposedWindow) throw bad("Say the day and the time window.");
  const mode = body.mode ?? "simple";
  const shape = body.shape ?? "pick_place";
  if (concierge && (shape !== "rsvp" || body.options?.length !== 1 || body.options[0] !== concierge.placeId))
    throw bad("A pick from Tilly is one place on an RSVP plan.");
  const now = await dbNow(tx);
  // pbp63: "Plan this" on an event takes the date and time from the event, not from the caller.
  const fromEvent = request ? await timeFromEvent(tx, request, shape, now) : null;
  const planDate = fromEvent?.planDate ?? body.planDate;
  const proposedWindow = fromEvent?.window ?? body.proposedWindow;
  checkWindow(proposedWindow, now);
  if (body.deadline) {
    if (shape === "rsvp") throw bad("An RSVP plan has no cutoff.");
    if (Date.parse(body.deadline) <= now) throw bad("The deadline is already over.");
    if (Date.parse(body.deadline) > Date.parse(proposedWindow.start)) throw bad("The deadline must be before the time starts.");
  }
  // pbp62: every card is read from our own data first. One that has ended, closed or gone refuses the plan.
  const facts = request ? await loadCards(tx, request.cards, now) : [];
  const options = [...new Set(body.options ?? [])];
  const slots = [...new Set(body.slots ?? [])];
  const fake = options.map((id) => ({ placeId: id, name: "", fit: 0 }));
  const problems = v2.checkSetup({ mode, shape }, fake, slots.map((s, i) => ({ id: String(i), start: Date.parse(s) })))
    // Options can be added after the start; too few is checked when the vote needs them.
    .filter((p) => !(p === "too_few_options" || (p === "rsvp_needs_one_place" && options.length === 0 && shape !== "rsvp")));
  if (problems.length > 0) throw bad(SETUP_WORDS[problems[0]!]);
  // The same Crew rule as the older flow (createPlan): picked people keep the full invite check, the
  // Crew's members get the Crew check, and a person who joined the Crew by link may not start a Plan
  // for the whole Crew (plg3c review 1, major 1; plg3c check, major 1 on this path).
  let invitees = [...new Set(body.memberIds ?? [])];
  const crewChecked = new Set<string>();
  if (body.crewId) {
    const crew = await crewPlanInvitees(tx, body.crewId, userId);
    if (crew === null) throw notFound("No such Crew.");
    if (crew === "link_joiner") throw forbidden("Ask the Crew's owner to start a Plan for everyone, or pick people yourself.");
    for (const id of crew.invite) crewChecked.add(id);
    const inCrew = new Set(crew.members);
    invitees = [...new Set([...invitees.filter((id) => !inCrew.has(id)), ...crew.invite])];
  }
  const [me] = await tx<{ cityId: string | null }[]>`select city_id from public.users where id = ${userId}`;
  const settings = settingsIn({ anonymous_pitches: false, open_voting: false, show_pitched_by: false, tilly_picks: true,
    anyone_with_link: true, approval_needed: false, custom_deadline: !!body.deadline, loop: "v2",
    ...(fromEvent ? { time_from_event: fromEvent.eventId } : {}),
    ...(iDecide ? { i_decide: { show_name: iDecide.showName, suggestions: [] } } : {}) }, body.settings ?? {});
  const [p] = await tx<{ id: string }[]>`
    insert into public.plans (id, title, crew_id, organiser_id, occasion, city_id, area_id, plan_date, proposed_window,
                              deadline, settings, link_code, keycode, status, mode, shape, head_count, repeat_of_plan_id)
    values (coalesce(${concierge?.planId ?? null}::uuid, gen_random_uuid()), ${body.title ?? null}, ${body.crewId ?? null}, ${userId}, ${occasion},
            ${fromEvent?.cityId ?? body.cityId ?? me?.cityId ?? (await nairobiId(tx))}, ${body.areaId ?? null}, ${planDate},
            tstzrange(${proposedWindow.start}::timestamptz, ${proposedWindow.end}::timestamptz, '[)'),
            ${body.deadline ?? null}, ${tx.json(settings as never)}, ${linkCode()}, ${await freeKeycode(tx)}, 'gathering',
            ${mode}, ${shape}, ${body.headCount ?? null}, ${repeatOfPlanId})
    returning id`;
  const planId = p!.id;
  const row = await lockPlanRow(tx, planId, true);
  await insertInvites(tx, row, userId, invitees.filter((i) => i !== userId), crewChecked);
  const kept: PlanRequest["cards"] = [];
  for (const [i, target] of options.entries()) {
    if (concierge) {
      await addConciergePitch(tx, planId, target, concierge.reason);
      continue;
    }
    // A card is a place or an event. The request lists them in the order of `options` (no duplicates).
    const card = request?.cards[i];
    const kind = card?.eventId ? "eventId" : card?.activityId ? "activityId" : "placeId";
    const pitch = await addLoopPitch(tx, planId, userId, { [kind]: target, source: "search" });
    if (request && card) kept.push(keptCard(card, facts[i]!, pitch.id, now));
  }
  // plan/25: one place the organiser chose is not an Ask, so no request is kept; nobody asks for another place after "It's on".
  if (iDecide) await tx`update public.plans set repick_asks_on = false where id = ${planId}`;
  if (request && !iDecide) await saveRequest(tx, planId, keptRequest({ ...request, planDate, window: proposedWindow }, kept));
  if (slots.length > 0) await setSlots(tx, row, slots, now);
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
           values (${planId}, 'mode', ${userId}, ${mode === "simple" ? "Started in Simple mode." : "Started with the open vote."})`;
  if (shape === "rsvp") {
    // T1: shape D is locked the moment it is shared, on its one place.
    const loop = await loadLoop(tx, planId, { forUpdate: true });
    const { place } = decideLoop(loop);
    const at = v2.stateAtShare(shape);
    if (place.placeId === undefined || !at.lockReason) throw bad("An RSVP plan needs its one place.");
    const only = loop.input.options[0];
    if (only?.breaksLimit) throw new ApiError(409, "conflict", ruledOutWords(loop, only.placeId, userId));
    if (concierge) {
      // T1 with `concierge_pick`: "Plansy's pick, confirmed by <first name>."
      const name = loop.input.people.find((p) => p.id === userId)?.name ?? "The organiser";
      const why = v2.conciergePickWhy(loop.input.options[0]!, name);
      await lockLoop(tx, loop, { pitchId: place.placeId, reason: "concierge_pick", why, by: userId }, place);
    } else {
      await lockLoop(tx, loop, { pitchId: place.placeId, reason: at.lockReason, why: place.why, by: userId }, place);
    }
  }
  await settleLoop(tx, planId);
  return planId;
}

const SETUP_WORDS: Record<v2.SetupProblem, string> = {
  shape_needs_more_options: "Time slots and \"when?\" plans are under \"More options\" (the open vote) only.",
  too_few_options: "Simple mode offers 2 or 3 places.",
  too_many_options: "Too many places: Simple mode offers 2 or 3, the open vote up to 6.",
  too_many_slots: "At most 3 time slots.",
  slots_not_on_this_shape: "Time slots are for \"when?\" plans only.",
  needs_slots: "A \"when?\" plan needs at least one time slot.",
  rsvp_needs_one_place: "This kind of plan has exactly one place.",
};

/**
 * Shapes B and C: replace the slots (up to 3, in the future, before the window ends). A slot whose
 * time stays keeps its row and every answer on it; only a slot that left is deleted (G2 minor 13).
 */
async function setSlots(tx: Tx, row: PlanRow, slots: string[], nowMs: number): Promise<void> {
  if (!hasSlots(row.shape)) throw bad(SETUP_WORDS.slots_not_on_this_shape);
  const times = [...new Set(slots.map((s) => Date.parse(s)))].sort((a, b) => a - b);
  if (times.length > 3) throw bad(SETUP_WORDS.too_many_slots);
  if (times.some((t) => t <= nowMs)) throw bad("A time slot is already over.");
  await syncSlots(tx, row.id, times);
}

/** The caller's saved taste profile as a starting point for the three limits. Own row only, and only with the consent. */
async function readPrefill(deps: Deps, userId: string) {
  return deps.db.asUser(userId, async (tx) => {
    const [s] = await tx<{ diet: string[]; allergies: string[]; maxSpendMinor: number | null; currency: string | null; cantTravelAreaIds: string[] }[]>`
      select diet, allergies, max_spend_minor, currency, cant_travel_areas as cant_travel_area_ids
        from public.user_sensitive where user_id = ${userId}`;
    if (!s) return null;
    const consent = await latestConsent(tx, userId, "sensitive_profile");
    return {
      diet: consent?.granted ? s.diet : [],
      allergies: consent?.granted ? s.allergies : [],
      maxSpendMinor: s.maxSpendMinor,
      currency: s.currency,
      cantTravelAreaIds: s.cantTravelAreaIds,
    };
  });
}

/** Only ever the caller's own row: read as the caller, under the owner-only policy. */
async function readOwnNeeds(deps: Deps, planId: string, userId: string) {
  const [n] = await deps.db.asUser(userId, (tx) => tx<
    { budgetCapMinor: number | null; currency: string | null; notTonight: string[]; startAreaId: string | null; lat: number | null; lng: number | null;
      diet: string[] | null; allergies: string[] | null; cantTravelAreas: string[] | null }[]
  >`-- A limit never said for this Plan shows the profile's value (the same rule the Plan's check uses).
    select n.budget_cap_minor, n.currency, n.not_tonight, n.start_area_id,
           coalesce(n.diet, case when sc.granted then s.diet end) as diet,
           coalesce(n.allergies, case when sc.granted then s.allergies end) as allergies,
           coalesce(n.cant_travel_areas, s.cant_travel_areas) as cant_travel_areas,
           extensions.st_y(n.start_point::extensions.geometry) as lat, extensions.st_x(n.start_point::extensions.geometry) as lng
      from public.plan_private_needs n
      left join lateral (select c.granted from public.consents c where c.user_id = n.user_id and c.type = 'sensitive_profile'
                          order by c.seq desc limit 1) sc on true
      left join public.user_sensitive s on s.user_id = n.user_id
     where n.plan_id = ${planId} and n.user_id = ${userId}`);
  if (!n) return null;
  return {
    budgetCapMinor: n.budgetCapMinor,
    currency: n.currency,
    notTonight: n.notTonight,
    startAreaId: n.startAreaId,
    diet: n.diet ?? [],
    allergies: n.allergies ?? [],
    cantTravelAreaIds: n.cantTravelAreas ?? [],
    startPoint: n.lat != null && n.lng != null ? { lat: n.lat, lng: n.lng } : null,
  };
}

export { enginePlan };

/** The start or the end of a time window moved by a minute or more (T37). */
export function timeMoved(start: Date | null, end: Date | null, next: { start: string; end: string }): boolean {
  if (!start || !end) return false;
  return Math.abs(start.getTime() - Date.parse(next.start)) >= 60_000 || Math.abs(end.getTime() - Date.parse(next.end)) >= 60_000;
}
