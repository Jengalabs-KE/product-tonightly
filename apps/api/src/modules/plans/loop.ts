/**
 * The group loop of plan/12 (G3, first part) on huddle engine v2 and the G2 schema.
 *
 * Simple mode is the default preset: the organiser offers 2 or 3 options and each friend's one tap
 * is a pick (an In of kind `pick`). "More options" opens the vote: picks become In votes of kind
 * `vote`, and friends vote In / Maybe / Pass on up to 6 places. The winner rules, the cutoff (K1),
 * the lock confirm (K2) and "Just pick" all come from the engine; this file only loads the Plan,
 * stores the result and keeps the timers.
 *
 * Every function here runs with the service key, inside the API or the worker. The engine input
 * carries first names and votes; what is stored for the group (plan_results) is counts and one
 * line, never who voted what.
 */
import { OWN_UNDER_18 } from "../../lib/age";
import { scoreAll, v2, type Constraint } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { blockedBetween } from "../blocks/between";
import { headCountOf, planCard } from "./card";
import { locksOf, quietFor } from "./decided-by";
import { flagsOf, isOpen, loadPlanState, pitcherOf, zoneOffset, type PlanRow, type PlanState } from "./engine";
import { organiserLimitLine } from "./list";
import { iDecideView, isIDecide, noVoteHere } from "./i-decide-state";
import { agreeSlot, decideSlotOf, hasSlots, worksBySlot } from "./slots";
import { memberStillComing, nudgeCount, pinnedNoteOf, reminderDueTimes } from "./night";
import { LOOP_TIMER_KINDS, loopStartOf, scheduleNightTimers } from "./timers";

export const LOOP_ENGINE_VERSION = "huddle-engine@v2";
export const LOOP_WEIGHTS_VERSION = "v2-fit@0.1.0";

/** Timer kinds the group loop owns on a Plan (plan/12 1.6): K1, K1's nudges, K2, K4, K13, K22. */
export const LOOP_TIMERS = LOOP_TIMER_KINDS;

export interface Loop {
  state: PlanState;
  row: PlanRow;
  plan: v2.Plan;
  input: v2.PlanInput;
  /** Pitch id to the people who said they are under 18, which rules it out. Server only: each is told about themselves alone. */
  ageMissing: Map<string, string[]>;
  /** Pitch id to why the place breaks a limit, in words the whole group may read (`flagsOf`). */
  limitWords: Map<string, string[]>;
  /** Pitch ids of places closed for some or all of the plan's time. */
  closed: Set<string>;
  /** Pitch id to the head count it can't take. A fact about the place, so the group may be told. */
  tooSmall: Map<string, number>;
  /** The newest stored result of a decided plan: what was decided, whatever changed since. */
  stored: StoredResult | null;
  /** Pitch id to the name of the place or event it offers. */
  pitchName: Map<string, string>;
  /** K16 as stored at the lock (`plans.repick_close_at`); null before the lock and on shape D. */
  repickCloseAt: number | null;
  /** Every vote and pick still stored, also on places since taken off the list. */
  allVotes: v2.Vote[];
  /** Simply decide: "Not this one" taps by people who are in (ps34, F13). */
  rejects: v2.Reject[];
  /** Open vote: the organiser's "join and pitch until" time (ps34, F20), or null. */
  pitchUntil: number | null;
}

interface StoredResult {
  id: string;
  winner: string;
  runnerUps: string[];
  line: string | null;
  counts: { pitchId: string; in: number; maybe: number; pass: number; picks: number }[];
}

/** States of a decided plan that is still going. */
const DECIDED_LIVE = ["locked", "booking", "booked"];

/**
 * K16 for a plan: 90 minutes before the table, 3 hours before when a table is confirmed, never after
 * a deposit is marked paid (then it is `now`). Null on shape D, which takes no asks. A "Deposit paid"
 * counts only on a booking that still stands, the same test as the database's own guard
 * (`private.g2_plan_deposit_paid`).
 */
export async function repickCloseAtFor(tx: Tx, row: PlanRow, now: number): Promise<number | null> {
  if (row.shape === "rsvp") return null;
  const b = await bookingFacts(tx, row.id);
  return v2.k16RepickCloseAt(tableTime(row), { tableConfirmed: b.confirmed, ...(b.depositPaid ? { depositPaidAt: now } : {}) });
}

/** Whether a table is confirmed, and whether the organiser marked a deposit paid on a booking that stands. */
export async function bookingFacts(tx: Tx, planId: string): Promise<{ confirmed: boolean; depositPaid: boolean }> {
  const [b] = await tx<{ confirmed: boolean; depositPaid: boolean }[]>`
    select exists (select 1 from public.bookings where plan_id = ${planId} and state = 'confirmed') as confirmed,
           exists (select 1 from public.bookings b
                    where b.plan_id = ${planId} and b.deposit_paid
                      and b.state not in ('declined', 'no_reply', 'expired', 'send_failed', 'withdrawn',
                        'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out', 'released')) as deposit_paid`;
  return b!;
}

function loopState(status: string): v2.PlanState {
  if (status === "gathering" || status === "voting") return "open";
  return status as v2.PlanState;
}

/** The table time: the agreed window's start, else the proposed one's (shape A and D's fixed time). */
function tableTime(row: PlanRow): number {
  return (row.aStart ?? row.wStart ?? row.createdAt).getTime();
}

/** Reads everything the v2 engine needs for one Plan. Service key only. */
export async function loadLoop(tx: Tx, planId: string, opts: { forUpdate?: boolean } = {}): Promise<Loop> {
  const state = await loadPlanState(tx, planId, { forUpdate: opts.forUpdate ?? false, withProfiles: true, placesFor: "all" });
  const { row } = state;
  const zone = row.timeZone ?? "Africa/Nairobi";
  const table = tableTime(row);

  const names = await tx<{ id: string; firstName: string | null }[]>`
    select u.id, u.first_name from public.users u
     where u.id in (select user_id from public.plan_members where plan_id = ${planId})`;
  const nameOf = new Map(names.map((n) => [n.id, n.firstName ?? "Someone"]));
  const people: v2.Person[] = state.members.map((m) => ({
    id: m.userId,
    kind: "member",
    name: nameOf.get(m.userId) ?? "Someone",
    in: m.state === "in",
    reachable: true,
    joinedAt: m.joinedAt.getTime(),
    // Guests give no start point, so only members can count for the shorter trip.
    ...(state.starts?.has(m.userId) ? { hasStartArea: true } : {}),
  }));
  const guests = await tx<{ id: string; kind: "light" | "named"; claimed: boolean; firstName: string; state: string; reachable: boolean; createdAt: Date }[]>`
    select id, kind, token_hash is not null as claimed, first_name, state, reachable, created_at from public.plan_guests
     where plan_id = ${planId} and join_approved order by created_at, id`;
  for (const g of guests) {
    people.push({
      id: g.id,
      // A claimed name speaks for itself on the guest page, so its vote counts like a light guest's.
      kind: g.kind === "light" || g.claimed ? "light_guest" : "named_guest",
      name: g.firstName,
      in: g.state === "in",
      reachable: g.reachable,
      joinedAt: g.createdAt.getTime(),
    });
  }

  // Fit and the profile limits come from the v1 scorer with v2's config (no stand-in votes). Votes
  // are left out on purpose: the count decides, the fit only orders and breaks ties.
  const travelOf = new Map(state.places?.map((p) => [p.id, p.travelMinutes]));
  const fitOf = new Map<string, { fit: number; eligible: boolean; name: string; failures: Constraint[] }>();
  // The plan's one head count: guests and a count set by hand included, not only the members scored.
  const groupSize = (await headCountOf(tx, row)).total;
  if (state.places && state.profiles && state.pool.length > 0) {
    const scored = scoreAll({
      plan: state.plan,
      members: state.profiles,
      limitOnly: state.guestLimits,
      places: state.places,
      pitches: state.pool,
      votes: [],
      now: state.now,
      config: v2.V2_FIT_CONFIG,
      groupSize,
    });
    for (const s of scored.scores) fitOf.set(s.placeId, { fit: s.score, eligible: s.eligible, name: s.name, failures: s.failures });
  }
  const targetNames = await tx<{ id: string; name: string | null }[]>`
    select x.id, coalesce(p.name, e.title, a.title) as name from public.pitches x
      left join public.places p on p.id = x.place_id left join public.events e on e.id = x.event_id
      left join public.activities a on a.id = x.activity_id and private.activity_is_listed(a.id)
     where x.plan_id = ${planId} and x.status = 'active'`;
  const pitchName = new Map(targetNames.map((t) => [t.id, t.name ?? "This place"]));
  const ageMissing = new Map<string, string[]>();
  const limitWords = new Map<string, string[]>();
  const closed = new Set<string>();
  const tooSmall = new Map<string, number>();
  const options: v2.Option[] = state.poolRows.map((p) => {
    const f = fitOf.get(p.targetId);
    const missing = f?.failures.find((x) => x.kind === "age")?.memberIds ?? [];
    if (missing.length) ageMissing.set(p.id, missing);
    if (f && !f.eligible) limitWords.set(p.id, flagsOf(f.failures));
    if (f?.failures.some((x) => x.kind === "hours")) closed.add(p.id);
    if (f?.failures.some((x) => x.kind === "capacity")) tooSmall.set(p.id, groupSize);
    const o: v2.Option = {
      placeId: p.id,
      name: pitchName.get(p.id) ?? f?.name ?? "This place",
      fit: f?.fit ?? 0,
      addedAt: p.createdAt.getTime(),
      addedBy: pitcherOf(p),
    };
    if (f && !f.eligible) o.breaksLimit = true;
    const trips = Object.entries(travelOf.get(p.targetId) ?? {}).filter((t): t is [string, number] => t[1] !== undefined);
    if (trips.length > 0) o.travelMinutes = Object.fromEntries(trips);
    return o;
  });

  const voteRows = await tx<{ personId: string; pitchId: string; value: v2.VoteValue; kind: v2.VoteKind; castAt: Date; listed: boolean }[]>`
    select coalesce(v.user_id, v.guest_id) as person_id, v.pitch_id, v.value, v.kind, v.cast_at, p.status = 'active' as listed
      from public.votes v join public.pitches p on p.id = v.pitch_id
     where v.plan_id = ${planId}`;
  const allVotes: v2.Vote[] = voteRows.map((v) => ({ personId: v.personId, placeId: v.pitchId, value: v.value, kind: v.kind, at: v.castAt.getTime() }));
  // Only votes on places still listed count; `allVotes` is for what the lock line may claim.
  const votes = allVotes.filter((_, i) => voteRows[i]!.listed);

  const cantRows = await tx<{ personId: string; pitchId: string; source: "member" | "guest"; override: v2.CantOverride | null; createdAt: Date }[]>`
    select coalesce(user_id, guest_id) as person_id, pitch_id, source, override, created_at
      from public.plan_cants where plan_id = ${planId}`;
  const cants: v2.Cant[] = cantRows.map((c) => ({ personId: c.personId, placeId: c.pitchId, source: c.source, at: c.createdAt.getTime() }));
  const overrides: Partial<Record<string, v2.CantOverride>> = {};
  for (const c of cantRows) if (c.override) overrides[c.pitchId] = c.override;

  const slotRows = await tx<{ id: string; startsAt: Date }[]>`
    select id, starts_at from public.plan_slots where plan_id = ${planId} order by position`;
  const answerRows = await tx<{ personId: string; slotId: string }[]>`
    select coalesce(user_id, guest_id) as person_id, slot_id from public.plan_slot_answers where plan_id = ${planId} and works`;

  // "Asks turned off" is `plans.repick_asks_on`; K16 as stored is `repick_close_at`; the lock time is
  // the newest plan_results row (PlanRow has neither column, and engine.ts is not this part's).
  const [lockInfo] = await tx<{ asksOn: boolean; closeAt: Date | null; lockedAt: Date | null }[]>`
    select p.repick_asks_on as asks_on, p.repick_close_at as close_at,
           (select max(r.created_at) from public.plan_results r where r.plan_id = p.id) as locked_at
      from public.plans p where p.id = ${planId}`;
  const plan: v2.Plan = {
    id: row.id,
    mode: row.mode,
    shape: row.shape,
    state: loopState(row.status),
    organiserId: row.organiserId ?? "",
    // The loop starts at the later of "made" and "moved to another day": a plan made earlier and moved
    // to tonight still gets a cutoff in the future. K1, and K4 for shape D, read this; K5 uses sharedAt.
    createdAt: loopStartOf(row),
    sharedAt: row.createdAt.getTime(),
    tableTime: table,
    utcOffsetMin: Math.round(zoneOffset(zone, table) / 60_000),
    repickAsksOn: lockInfo?.asksOn !== false,
    suggestAnotherOn: row.settings.suggest_another === true,
  };
  if (isIDecide(row)) plan.noCutoff = true;
  if (row.coOrganiserId) plan.coOrganiserId = row.coOrganiserId;
  if (row.settings.custom_deadline === true && row.deadline) plan.cutoffOverride = row.deadline.getTime();
  if (row.headCount != null) plan.headCountOverride = row.headCount;
  if (row.lockReason) plan.lockReason = row.lockReason as v2.LockReason;
  if (row.decidedPitchId) plan.lockedPlaceId = row.decidedPitchId;
  if (DECIDED_LIVE.includes(row.status) && lockInfo?.lockedAt) plan.lockedAt = lockInfo.lockedAt.getTime();

  const [stored] = DECIDED_LIVE.includes(row.status)
    ? await tx<StoredResult[]>`
        select id, winning_pitch_id as winner, runner_up_ids as runner_ups, why ->> 'line' as line, coalesce(counts -> 'pitches', '[]'::jsonb) as counts
          from public.plan_results where plan_id = ${planId} and winning_pitch_id is not null order by created_at desc, id desc limit 1`
    : [];

  const rejectRows = await tx<{ personId: string; pitchId: string; createdAt: Date }[]>`
    select coalesce(user_id, guest_id) as person_id, pitch_id, created_at from public.plan_rejects where plan_id = ${planId}`;
  const rejects: v2.Reject[] = rejectRows.map((r) => ({ personId: r.personId, placeId: r.pitchId, at: r.createdAt.getTime() }));
  const pitchUntil = pitchUntilOf(row);

  const input: v2.PlanInput = {
    plan,
    people,
    options,
    votes,
    cants,
    overrides,
    slots: slotRows.map((s) => ({ id: s.id, start: s.startsAt.getTime() })),
    slotAnswers: answerRows,
    now: state.now,
  };
  return { state, row, plan, input, ageMissing, limitWords, closed, tooSmall, stored: stored ?? null, pitchName, repickCloseAt: lockInfo?.closeAt ? lockInfo.closeAt.getTime() : null, rejects, pitchUntil, allVotes };
}

/** The organiser's "join and pitch until" time, from `plans.settings.pitch_until` (open vote only). */
export function pitchUntilOf(row: Pick<PlanRow, "mode" | "settings">): number | null {
  const v = row.settings.pitch_until;
  if (row.mode !== "open" || typeof v !== "string") return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

/** K1 (or the organiser's cutoff), the lock (K2, or the cutoff when K2 is too close to the start) and K4 for a Plan. */
export function loopTimes(plan: v2.Plan): { cutoff?: number; lockAt?: number; rsvpBy?: number } {
  const cutoff = v2.cutoffOf(plan);
  const lockAt = v2.lockAtOf(plan);
  const out: { cutoff?: number; lockAt?: number; rsvpBy?: number } = {};
  if (cutoff !== undefined) out.cutoff = cutoff;
  if (lockAt !== undefined) out.lockAt = lockAt;
  const rsvpBy = v2.rsvpByOf(plan);
  if (rsvpBy !== undefined) out.rsvpBy = rsvpBy;
  return out;
}

/**
 * Stores the cutoff (K1, unless the organiser set one) and replaces the Plan's timers with ones
 * for its current version: K1 the lock prompt (`plan_deadline`), K2 the lock on the leader
 * (`plan_lock_confirm`), and K4 "RSVP by" on shape D (`plan_rsvp_by`). A cutoff the organiser set
 * at or after the start (or just before it) moves to shortly before it, so the Plan can still decide.
 * A lock time that has already passed (an earlier time confirmed, a change after the vote closed) gets a
 * fresh cutoff: the timers for the old one would never fire, and the Plan would stay open for good.
 */
export async function settleLoop(tx: Tx, planId: string): Promise<void> {
  let loop = await loadLoop(tx, planId, { forUpdate: true });
  const own = loop.plan.cutoffOverride;
  const last = v2.lastCutoff(loop.state.now, loop.plan.tableTime);
  if (own !== undefined && last !== undefined && own > last) {
    await tx`update public.plans set deadline = ${new Date(last)}, updated_at = now() where id = ${planId}`;
    loop = await loadLoop(tx, planId, { forUpdate: true });
  }
  const t = loopTimes(loop.plan);
  if (loop.row.settings.custom_deadline !== true) {
    await tx`update public.plans set deadline = ${t.cutoff !== undefined ? new Date(t.cutoff) : null},
               rsvp_by = ${t.rsvpBy !== undefined ? new Date(t.rsvpBy) : null}, updated_at = now() where id = ${planId}`;
    loop = await loadLoop(tx, planId, { forUpdate: true });
  } else if (loop.row.shape === "rsvp") {
    await tx`update public.plans set rsvp_by = ${t.rsvpBy !== undefined ? new Date(t.rsvpBy) : null}, updated_at = now() where id = ${planId}`;
  }
  const lockAt = loopTimes(loop.plan).lockAt;
  const start = startOf(loop);
  if (isOpen(loop.row.status) && lockAt !== undefined && lockAt <= loop.state.now && start > loop.state.now) {
    await storeFreshCutoff(tx, planId, loop.state.now, start);
    loop = await loadLoop(tx, planId, { forUpdate: true });
  }
  await scheduleLoopTimers(tx, loop);
}

/** When the Plan starts: on a "when?" plan the slot that would win, not the proposed start. */
function startOf(loop: Loop): number {
  return (hasSlots(loop.row.shape) ? decideSlotOf(loop).start : undefined) ?? loop.plan.tableTime;
}

/**
 * A new cutoff for an open Plan whose old one is no use: one hour from now, and at least 15 minutes (K2)
 * before its time starts, or half-way there when it starts within 30 minutes. The one-off extension is
 * given back.
 */
export async function storeFreshCutoff(tx: Tx, planId: string, now: number, start: number): Promise<void> {
  const cutoff = Math.min(now + 3600_000, Math.max(start - v2.k2LockAt(0), (now + start) / 2));
  await tx`update public.plans set deadline = ${new Date(cutoff)}, extended = false,
             settings = settings || '{"custom_deadline": true}'::jsonb, updated_at = now()
           where id = ${planId}`;
}

export async function scheduleLoopTimers(tx: Tx, loop: Loop): Promise<void> {
  const { row, state } = loop;
  await tx`update public.job_timers set fired_at = now(), result = 'replaced', updated_at = now()
            where target_id = ${row.id} and kind = any(${[...LOOP_TIMERS]}::text[]) and fired_at is null`;
  const t = loopTimes(loop.plan);
  const add = async (kind: (typeof LOOP_TIMERS)[number], at: number | undefined) => {
    if (at === undefined || at <= state.now) return;
    await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
             values (${kind}, ${row.id}, ${new Date(at)}, ${row.stateVersion})`;
  };
  if (isOpen(row.status)) {
    await add("plan_deadline", t.cutoff);
    // When the Plan locks at the cutoff itself, the one timer does both.
    if (t.lockAt !== t.cutoff) await add("plan_lock_confirm", t.lockAt);
    // Only a Plan whose time has started gets here with its lock time passed. The timer runs at once and says so.
    if (t.lockAt !== undefined && t.lockAt <= state.now) await add("plan_lock_confirm", state.now + 1);
    // T34 (ps34): reminders to people who have not answered, half-time and 1 hour before the cutoff.
    for (const at of reminderDueTimes(loop)) await add("plan_nudge", at);
  }
  if (row.shape === "rsvp" && !["cancelled", "expired", "happened"].includes(row.status)) await add("plan_rsvp_by", t.rsvpBy);
  // K13 and K22 only exist once the plan is decided (and not closed); they follow the table time.
  await scheduleNightTimers(tx, row.id, row.status, tableTime(row), state.now, row.stateVersion);
  // plan/25: an "I decide" plan has no cutoff to end it, so one that nobody confirmed ends as a decided one does.
  if (isIDecide(row) && isOpen(row.status)) {
    await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
             values ('plan_expire', ${row.id}, ${new Date(Math.max(tableTime(row) + v2.K.K22.afterTableMs, state.now))}, ${row.stateVersion})`;
  }
}

/**
 * The Plan's decision now. Simple mode with "Not this one" taps runs Simply decide (ps34, F13): the
 * turned-down options are left out, so the next best comes up with its own line. Nothing left is
 * "nothing passes": Plansy offers new options, or the organiser opens the vote or just picks.
 */
export function decideLoop(loop: Loop): v2.PlanDecision {
  const d = v2.decidePlan(loop.input);
  const { plan } = loop.input;
  if (plan.mode !== "simple" || plan.shape !== "pick_place" || loop.rejects.length === 0) return d;
  const s = v2.simplyDecide({ planId: plan.id, organiserId: plan.organiserId, people: loop.input.people, options: loop.input.options, votes: loop.input.votes, rejects: loop.rejects });
  if (s.rejected.length === 0) return d;
  const removed = s.rejected.map((placeId) => ({ placeId, reason: "cant" as const }));
  if (s.status === "no_second_best" || !s.proposal) {
    return {
      place: {
        status: "nothing_passes",
        why: { code: "no_picks_default", line: "Every option was turned down. Plansy will offer 2 new options, or the organiser can open the vote or add another place." },
        ranking: [],
        removed,
        organiserNotes: [],
      },
    };
  }
  return {
    place: {
      status: s.status === "needs_organiser" ? "needs_organiser" : "decided",
      placeId: s.proposal.placeId,
      why: s.proposal.why,
      ranking: s.ranking,
      removed,
      organiserNotes: [],
    },
  };
}

/** The vote's result for the Plan view: ready or not, winner, reason, runner-up, next action (ps34). */
export function resultOf(loop: Loop) {
  const r = v2.voteResult(loop.input, loop.pitchUntil !== null ? { pitchUntil: loop.pitchUntil } : {});
  const decision = decideLoop(loop).place;
  const ready = r.ready;
  const decidedNow = r.phase === "decided";
  const next = decidedNow ? r.next : r.phase === "join_pitch" ? r.next : v2.nextActionOf(decision, { ready, mode: loop.input.plan.mode });
  const placeOf = (t: v2.PlaceTally | undefined) =>
    t ? { pitchId: t.placeId, name: t.name, in: t.in, maybe: t.maybe, pass: t.pass, picks: t.picks } : null;
  const winnerT = decision.placeId !== undefined ? decision.why.winner ?? decision.ranking.find((t) => t.placeId === decision.placeId) : undefined;
  const runnerT = decision.placeId !== undefined ? decision.why.runnerUp ?? decision.ranking.find((t) => t.placeId !== decision.placeId) : undefined;
  const show = ready || decidedNow;
  // Once decided, what was stored stands: worked out again, a guest who drops out could make the winner "second best".
  const was = decidedNow ? loop.stored : null;
  const storedPlace = (id: string | undefined) => {
    if (id === undefined) return null;
    const c = was?.counts.find((x) => x.pitchId === id) ?? liveCounts(loop, id);
    return { pitchId: id, name: loop.pitchName.get(id) ?? "This place", in: c.in, maybe: c.maybe, pass: c.pass, picks: c.picks };
  };
  const cutoff = v2.cutoffOf(loop.input.plan);
  return {
    ready,
    because: r.because,
    phase: r.phase,
    winner: was ? storedPlace(was.winner) : show ? placeOf(winnerT) : null,
    reason: was ? was.line ?? decision.why.line : show ? sizeSaid(loop, decision.why).line : null,
    // A runner-up taken off the list since is not offered.
    runnerUp: was ? storedPlace(was.runnerUps.find((id) => loop.pitchName.has(id))) : show ? placeOf(runnerT) : null,
    turnedDown: decision.removed.filter((x) => loop.rejects.some((j) => j.placeId === x.placeId)).map((x) => x.placeId),
    next: {
      kind: next.kind,
      who: next.who,
      pitchId: "placeId" in next ? next.placeId : null,
      until:
        next.kind === "wait_for_pitches" ? new Date(next.until).toISOString()
        : next.kind === "wait_for_votes" && cutoff !== undefined ? new Date(cutoff).toISOString() : null,
      also: next.kind === "offer_new_options" ? next.also : [],
    },
  };
}

/** The votes standing on one place now, for a place the stored counts leave out (it was ruled out, then chosen "in the chat"). */
function liveCounts(loop: Loop, pitchId: string) {
  const { people, options, votes, plan } = loop.input;
  const simple = plan.mode === "simple";
  const t = v2.tally(options.filter((o) => o.placeId === pitchId), v2.latestVotes(votes, simple ? "pick" : "vote", people, [pitchId])).get(pitchId);
  return { in: t?.in ?? 0, maybe: t?.maybe ?? 0, pass: t?.pass ?? 0, picks: simple ? t?.in ?? 0 : 0 };
}

/**
 * "Nobody voted" is not so when the votes are on a place ruled out for its size, so the line says that
 * instead. Only the size is said: any other reason a place is out may be someone's private limit.
 */
function sizeSaid(loop: Loop, why: v2.Why): v2.Why {
  if (why.code !== "no_votes" && why.code !== "no_picks_default") return why;
  const here = new Set(loop.input.people.filter((p) => p.in).map((p) => p.id));
  const small = loop.input.options.filter((o) => loop.tooSmall.has(o.placeId)
    && loop.input.votes.some((v) => v.placeId === o.placeId && here.has(v.personId) && (why.code === "no_votes" || (v.kind === "pick" && v.value === "in"))));
  if (small.length === 0) return why;
  return { ...why, line: `${listed(small.map((o) => o.name))} can't take a group of ${loop.tooSmall.get(small[0]!.placeId)}. ${notCounted(why.line)}` };
}

/** The "nobody voted" lines, said for votes that are there but on places no longer in the running. */
const notCounted = (line: string): string =>
  line
    .replace("Nobody voted,", "No votes for a place still in the running,")
    // Not anchored: after a "Not this one" the line starts with what was turned down.
    .replace(/Nobody has picked yet, so (?:the first option, )?(.+?), stands\./, (_, name: string) => `No picks for a place still in the running, so ${name} stands.`);

/** Counts per place for the group. Never who. */
function countsOf(decision: v2.Decision) {
  return decision.ranking.map((t) => ({ pitchId: t.placeId, in: t.in, maybe: t.maybe, pass: t.pass, picks: t.picks }));
}

/**
 * "It's on" ends at the start: a message held back (quiet hours, a slow send) is not sent once the Plan
 * is under way. An organiser who locks after the start still tells everyone.
 */
export function endsAtStart(start: number, now: number): { expiresAt?: string } {
  return start > now ? { expiresAt: new Date(start).toISOString() } : {};
}

async function message(tx: Tx, planId: string, kind: string, body: string) {
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body) values (${planId}, 'system', ${kind}, ${body})`;
}

/**
 * Locks the Plan on one place (T2 to T5) or moves the lock to another (T20). Stores the reason and
 * the one "why" line with counts only, stops the open timers, logs the change and tells people.
 * Locking never sends anything to a venue.
 */
export async function lockLoop(
  tx: Tx,
  loop: Loop,
  pick: { pitchId: string; reason: v2.LockReason; why: v2.Why; by: string | null },
  decision: v2.Decision,
): Promise<void> {
  const { row } = loop;
  // Every lock comes here, also "It's on" and "We decided in the chat", which run no fit check: nobody who
  // said they are under 18 is given an 18+ place.
  if (loop.ageMissing.get(pick.pitchId)?.length) throw refusal("breaks_limit", loop, pick.pitchId, pick.by);
  const changed = pick.reason === "repick_swap" || pick.reason === "repick_vote";
  // Shapes B and C: the lock also settles the time. The slot most people in said works wins, a tie
  // goes to the earlier slot, and it becomes the agreed window. A re-pick moves the place only: the
  // time that was agreed stays.
  const slot = changed ? null : await agreeSlot(tx, loop);
  const runnerUps = decision.ranking.map((t) => t.placeId).filter((id) => id !== pick.pitchId).slice(0, 2);
  const counts = countsOf(decision);
  const why = {
    code: pick.why.code,
    line: pick.why.line,
    ...(pick.why.cantsOverridden ? { cantsOverridden: pick.why.cantsOverridden } : {}),
    ...(slot ? { slot: { code: slot.code, line: slot.line } } : {}),
  };
  const inCount = loop.input.people.filter((p) => p.in).length;
  await tx`insert into public.plan_results (plan_id, winning_pitch_id, runner_up_ids, score_parts, reasons, locked_how, lock_reason,
                                            why, counts, tie_break, engine_version, weights_version)
           values (${row.id}, ${pick.pitchId}, ${runnerUps}, ${tx.json({ status: "decided", summary: pick.why.line, inCount, scores: [] } as never)},
                   ${tx.json(slot ? [pick.why.line, slot.line] : [pick.why.line])}, ${pick.reason}, ${pick.reason}, ${tx.json(why as never)},
                   ${tx.json({ pitches: counts, ...(slot ? { slots: slot.counts } : {}) } as never)}, ${pick.why.code === "coin_flip" ? "coin_flip" : null},
                   ${LOOP_ENGINE_VERSION}, ${LOOP_WEIGHTS_VERSION})`;
  // K16 is set here, at every lock (also a swap): no asks after it (plan/12 1.6).
  const closeAt = await repickCloseAtFor(tx, row, loop.state.now);
  await tx`update public.plans set status = 'locked', decided_pitch_id = ${pick.pitchId}, lock_reason = ${pick.reason},
             repick_close_at = ${closeAt === null ? null : new Date(closeAt)},
             state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
  await tx`update public.job_timers set fired_at = now(), result = 'locked', updated_at = now()
            where target_id = ${row.id} and kind = any(${["plan_deadline", "plan_nudge", "plan_lock_confirm"]}::text[]) and fired_at is null`;
  // K13 (walk-in offer) and K22 (expiry) start at the lock; a re-pick replaces them with fresh ones.
  await scheduleNightTimers(tx, row.id, "locked", tableTime(row), loop.state.now, row.stateVersion + 1);
  const name = loop.pitchName.get(pick.pitchId) ?? "the place";
  const start = tableTime(row);
  // clock_timestamp(): a Plan made on shape D logs "mode" and then "lock" in one transaction, and the
  // card shows the latest, so the lock must sort after the line written a moment before it.
  await tx`insert into public.plan_changes (plan_id, what, by_user, by_kind, summary, created_at)
           values (${row.id}, ${changed ? "place" : "lock"}, ${pick.by}, ${pick.by ? "user" : "system"},
                   ${(changed ? `Changed to ${name}.` : `Locked on ${name}.${slot ? ` ${slot.line}` : ""}`).slice(0, 200)}, clock_timestamp())`;
  await message(tx, row.id, changed ? "repicked" : "locked", slot ? `${pick.why.line} ${slot.line}` : pick.why.line);
  // "It's on" for members who are in (guests are reached by lines the organiser posts, plan/12 1.7).
  await tx`insert into public.notifications (user_id, type, payload)
           select user_id, ${changed ? "plan_place_changed" : "plan_locked"},
                  ${tx.json({ planId: row.id, winningPitchId: pick.pitchId, lockReason: pick.reason, ...(changed ? {} : endsAtStart(start, loop.state.now)) })}
             from public.plan_members where plan_id = ${row.id} and join_approved and state = 'in'
              and user_id is distinct from ${pick.by}`;
  // T37 (ps34): a place change also reaches the people who said Maybe (the people in heard above).
  if (changed) {
    await tx`insert into public.notifications (user_id, type, payload)
             select user_id, 'plan_changed', ${tx.json({ planId: row.id, change: "place", winningPitchId: pick.pitchId })}
               from public.plan_members where plan_id = ${row.id} and join_approved and state = 'maybe'
                and user_id is distinct from ${pick.by}`;
  }
}

const listed = (names: string[]): string => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The lock's refusal when no place can win: the same words the plan page shows once the lock time has passed. */
function nothingPasses(loop: Loop, d: v2.Decision, by: string): ApiError {
  if (loop.input.options.length === 0) return new ApiError(409, "conflict", "There is no place on the list yet. Add one, then lock it.");
  return new ApiError(409, "conflict", `No place can win yet. ${whyNothingWins(loop, d, by)}`);
}

/**
 * The lock time has passed, the Plan is still open and no place can win: why and what to do, as `by`
 * may read it. Null otherwise. Nothing locks by itself from here until a place can win.
 */
function noWinnerNow(loop: Loop, lockAt: number | undefined, by: string): string | null {
  if (!isOpen(loop.row.status) || isIDecide(loop.row) || lockAt === undefined || loop.state.now < lockAt) return null;
  const { place } = decideLoop(loop);
  if (place.status !== "nothing_passes" && place.placeId !== undefined) return null;
  return loop.input.options.length ? whyNothingWins(loop, place, by) : 'There is no place on the list. Add one with "Pitch a spot".';
}

/**
 * Why no place can win, place by place, and what to do about it. Facts about a place (closed, too
 * small) are named; a person's own need is only "doesn't fit everyone's needs", as on the card.
 * The ways out are on the web and the phone: another place, or another time while none is agreed.
 */
function whyNothingWins(loop: Loop, d: v2.Decision, by: string): string {
  const { row, input } = loop;
  const turnedDown = new Set(loop.rejects.map((r) => r.placeId));
  // T39: while votes are hidden, only the organiser is told how a place did.
  const hidden = row.settings.hide_votes === true && by !== row.organiserId;
  const said = new Map<string, string[]>();
  for (const o of input.options) {
    const words = loop.limitWords.get(o.placeId);
    const why = words?.length ? words.join(" and ")
      : hidden ? "can't win yet"
      : !d.removed.some((x) => x.placeId === o.placeId) ? "got Passes and nobody in"
      : turnedDown.has(o.placeId) ? "was turned down" : "doesn't work for everyone";
    said.set(why, [...(said.get(why) ?? []), o.name]);
  }
  const lines = [...said].map(([why, names]) => `${listed(names)}: ${why}.`);
  const anyClosed = loop.closed.size > 0;
  const max = row.shape === "rsvp" || row.shape === "pick_time" ? 1 : row.mode === "simple" ? v2.LIMITS.simpleOptionsMax : v2.LIMITS.openListMax;
  const another = `dd ${anyClosed ? "a place that is open then" : "another place"} with "Pitch a spot"`;
  const mine = loop.state.poolRows.some((p) => p.pitchedBy === by);
  // Only the member who added a place can take it back, so a list of Tilly's and guests' places stays full.
  const theirs = loop.state.poolRows.some((p) => p.pitchedBy);
  const ways = [
    input.options.length < max ? `A${another}`
      : theirs ? `The list is full: ${mine ? "take your pitch back" : "ask someone to take their pitch back"}, then a${another}`
      : "The list is full: start a new plan",
    // Another time only helps a closed place, and only the organiser can agree one, while none is agreed.
    ...(anyClosed && !row.aStart && by === row.organiserId && row.shape === "pick_place" && typeof row.settings.time_from_event !== "string"
      ? ["agree another time"] : []),
  ];
  return `${lines.join(" ")} ${ways.join(", or ")}.`;
}

/** "Lock on X now?" Yes: the organiser or co-organiser locks on the leader (T3, T4, or T2 on the leader). */
export async function lockOnLeader(tx: Tx, planId: string, by: string): Promise<void> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  requireHost(loop, by);
  requireLoopOpen(loop.row);
  const { place } = decideLoop(loop);
  if (place.status === "nothing_passes" || place.placeId === undefined) throw nothingPasses(loop, place, by);
  const step = v2.lockStep(loop.input, place);
  const organiserName = loop.input.people.find((p) => p.id === by)?.name ?? "The organiser";
  let reason: v2.LockReason;
  if (step.action === "lock") reason = step.reason;
  else if (step.action === "prompt") reason = step.prompt === "cutoff" ? "deadline" : "early_agree";
  else reason = "organiser_pick";
  // Locking on the leader keeps the vote's own "why" line (the step that decided it).
  const c = v2.confirmLeader(place, organiserName, reason);
  if (!c) throw nothingPasses(loop, place, by);
  await lockLoop(tx, loop, { pitchId: c.placeId, reason: c.lockReason, why: lockedWhy(loop, c, organiserName), by }, place);
}

/**
 * The vote's "why" line is written before the lock: on a full tie it says the organiser picks, and
 * with no picks that the organiser is asked to confirm. Stored at the lock it says what happened:
 * `locker` is who locked, or null for the timer. Only the words change, never the place.
 * Votes on a place no longer in the running (ruled out, turned down or taken back) are not counted,
 * so the vote's line can say nobody voted when people did. It says so without naming who, or what
 * took the place out: limits are private. Only a place's size is said (`sizeSaid`).
 */
function lockedWhy(loop: Loop, c: { placeId: string; why: v2.Why }, locker: string | null): v2.Why {
  let why = sizeSaid(loop, c.why);
  const here = new Set(loop.input.people.filter((p) => p.in).map((p) => p.id));
  const cast = loop.allVotes.filter((v) => here.has(v.personId));
  if (why.code === "no_votes" && cast.length > 0) {
    why = { ...why, line: notCounted(why.line) };
  }
  if (why.code === "no_picks_default" && cast.some((v) => v.kind === "pick" && v.value === "in")) {
    why = { ...why, line: notCounted(why.line) };
  }
  const organiserName = loop.input.people.find((p) => p.id === loop.row.organiserId)?.name ?? "The organiser";
  if (why.code === "organiser_tiebreak" && locker !== null) {
    const name = loop.pitchName.get(c.placeId) ?? "one";
    return { ...why, line: why.line.replace(`${organiserName} picks.`, () => `${locker} locked it on ${name}.`) };
  }
  if (why.code === "no_picks_default") {
    const line = why.line
      .replace("Nobody has picked yet,", "Nobody picked,")
      .replace(`${organiserName} is asked to confirm.`, () => (locker === null ? "" : `${locker} confirmed it.`));
    return { ...why, line: line.trim() };
  }
  return why;
}

/** "Just pick" (T2) or "We decided in the chat" (T5). */
export async function lockOnPlace(tx: Tx, planId: string, by: string, pitchId: string, how: "pick" | "outside"): Promise<void> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  requireLoopOpen(loop.row);
  const { place } = decideLoop(loop);
  if (how === "outside") {
    // T5 is the organiser's alone (plan/12 1.3).
    if (by !== loop.row.organiserId) throw new ApiError(403, "forbidden", "Only the organiser can say the group decided in the chat.");
    if (!loop.input.options.some((o) => o.placeId === pitchId)) throw new ApiError(404, "not_found", "No such place in this Plan.");
    const c = v2.decidedInChat(pitchId);
    await lockLoop(tx, loop, { pitchId, reason: c.lockReason, why: c.why, by }, place);
    return;
  }
  requireHost(loop, by);
  const r = v2.justPick(loop.input, by, pitchId, place);
  if (!r.ok) throw refusal(r.reason, loop, pitchId, by);
  await lockLoop(tx, loop, { pitchId, reason: r.lockReason, why: r.why, by }, place);
}

/**
 * "Pick another" after the lock (T20): the organiser or co-organiser moves the Plan to another
 * listed place that breaks no limit, or (with no place given) to the runner-up. Bookings follow
 * plan/12 2.5, which is G4's part: here only a Plan that is locked and not booking moves.
 */
export async function repickLoop(tx: Tx, planId: string, by: string, pitchId?: string): Promise<void> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  requireHost(loop, by);
  if (loop.row.status !== "locked")
    throw new ApiError(409, "plan_closed", loop.row.status === "booking" || loop.row.status === "booked"
      ? "A booking is under way. Changing the place goes through the booking sheet."
      : "Only a decided Plan can change its place.");
  noVoteHere(loop.row);
  if (loop.row.shape === "rsvp") throw new ApiError(409, "conflict", "An RSVP plan has one place. Cancel it or start a new one.");
  const current = loop.row.decidedPitchId;
  // Ranked as the vote stands now (the locked place included), so "the runner-up" is the best other place.
  const { place } = v2.decidePlan({ ...loop.input, plan: { ...loop.plan, state: "open" } });
  const target = pitchId ?? place.ranking.map((t) => t.placeId).find((id) => id !== current);
  if (!target) throw new ApiError(409, "conflict", "There is no other place to move to. Add one first.");
  if (target === current) throw new ApiError(409, "conflict", "The Plan is already on that place.");
  const option = loop.input.options.find((o) => o.placeId === target);
  if (!option) throw new ApiError(404, "not_found", "No such place in this Plan.");
  if (option.breaksLimit) throw refusal("breaks_limit", loop, target, by);
  const s = v2.swapWhy(target);
  const why = { ...s.why, line: `Changed to ${option.name}. ${s.why.line}`.replace(/\s+$/, "") };
  await lockLoop(tx, loop, { pitchId: target, reason: s.lockReason, why, by }, place);
  // The open asks are answered by the swap. A member who asked is told, outside the message cap
  // (plan/12 1.7); a guest who asked sees it on their page.
  const closed = await tx<{ id: string; userId: string | null }[]>`
    update public.plan_repick_asks set status = 'swapped', closed_at = now(), updated_at = now()
     where plan_id = ${planId} and status = 'open' returning id, user_id`;
  for (const a of closed) {
    // As when the place is kept (repick.ts): the answer to an ask is one person's act, so it does not cross a block.
    if (!a.userId || (await blockedBetween(tx, a.userId, by))) continue;
    await tx`insert into public.notifications (user_id, type, payload)
             values (${a.userId}, 'plan_repick_answer', ${tx.json({ planId, askId: a.id, answer: "swapped" })})`;
  }
  await tx`update public.job_timers set fired_at = now(), result = 'closed', updated_at = now()
            where target_id = ${planId} and kind = 'repick_ask_lapse' and fired_at is null`;
}

/**
 * "More options" (open the vote). Each Simple-mode pick becomes an In of kind `vote` on the same
 * place: the vote row is the same row, so nobody holds two Ins on one place (04 step 5).
 */
export async function openVote(tx: Tx, planId: string, by: string): Promise<void> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  if (by !== loop.row.organiserId) throw new ApiError(403, "forbidden", "Only the organiser can open the vote.");
  requireLoopOpen(loop.row);
  noVoteHere(loop.row);
  if (loop.row.mode === "open") return;
  await tx`update public.votes set kind = 'vote', updated_at = now() where plan_id = ${planId} and kind = 'pick'`;
  await tx`update public.plans set mode = 'open', state_version = state_version + 1, updated_at = now() where id = ${planId}`;
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary) values (${planId}, 'mode', ${by}, 'The vote is open: In, Maybe or Pass on each place.')`;
  await message(tx, planId, "vote_opened", "The vote is open. Your pick counts as In; say In, Maybe or Pass on the other places.");
  await settleLoop(tx, planId);
}

/** What the plan says when its time started before anything was decided. */
export const STARTED_UNDECIDED = "The time came before this plan was decided. Organiser: pick a place, or call the plan off.";

/** Says once, on the Plan, that its time started while it was still open. No push: the night is under way. */
export async function sayStarted(tx: Tx, planId: string, start: number): Promise<void> {
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
           select ${planId}, 'system', 'started_undecided', ${STARTED_UNDECIDED}
            where not exists (select 1 from public.plan_messages
                               where plan_id = ${planId} and kind = 'started_undecided' and created_at >= ${new Date(start)})`;
}

/**
 * The lock time came and the Plan is still open, because no place could win. An open Plan always has a
 * next look: shortly before the start, and then at the start, where it says that its time came. Whatever
 * changes in between (a need, a place, a vote) can still decide it.
 */
async function lookAgain(tx: Tx, loop: Loop, start: number): Promise<void> {
  const { now } = loop.state;
  const last = v2.lastCutoff(now, start);
  const at = last === undefined || last - now < 60_000 ? start : last;
  await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
           select 'plan_lock_confirm', ${loop.row.id}, ${new Date(at)}, ${loop.row.stateVersion}
            where not exists (select 1 from public.job_timers
                               where target_id = ${loop.row.id} and kind = 'plan_lock_confirm' and fired_at is null)`;
}

/**
 * A vote, an answer or a new place after the lock time has passed. If a place can win now, the vote
 * closes again soon (`storeFreshCutoff`), the organiser is asked, and the Plan locks. While the worker
 * still has to take its look at the lock time, that look decides.
 */
async function closeAgain(tx: Tx, loop: Loop): Promise<void> {
  const lockAt = v2.lockAtOf(loop.plan);
  if (lockAt === undefined || loop.state.now < lockAt || decideLoop(loop).place.placeId === undefined) return;
  const [coming] = await tx`
    select 1 from public.job_timers
     where target_id = ${loop.row.id} and kind in ('plan_deadline', 'plan_lock_confirm') and fired_at is null and due_at <= now()
    union all
    select 1 from public.jobs
     where kind in ('plan.deadline', 'plan.lock_confirm') and state in ('queued', 'running') and payload ->> 'planId' = ${loop.row.id}
    limit 1`;
  if (!coming) await settleLoop(tx, loop.row.id);
}

/**
 * The timer (K1, K2) or a change: at K2 lock on the leader; at K1 ask the organiser
 * ("Lock on X? Yes / Pick another"). Nothing passes: ask the organiser, never lock.
 */
export async function evaluateLoop(
  tx: Tx,
  planId: string,
  opts: { trigger: "deadline" | "vote" | "organiser" | "lock_confirm" },
): Promise<{ locked: true; how: v2.LockReason } | { locked: false; action: "open" | "closed" | "prompt" | "started" }> {
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  if (!isOpen(loop.row.status)) return { locked: false, action: "closed" };
  const start = startOf(loop);
  if (opts.trigger !== "organiser" && loop.state.now >= start) {
    if (opts.trigger !== "vote" && !isIDecide(loop.row)) await sayStarted(tx, planId, start);
    return { locked: false, action: "started" };
  }
  // plan/25: only the organiser's own "It's on" decides an "I decide" plan.
  if (isIDecide(loop.row)) return { locked: false, action: "open" };
  // A vote never locks a Plan (plan/12 T3: there is no automatic "everyone voted" lock).
  if (opts.trigger === "vote") {
    await closeAgain(tx, loop);
    return { locked: false, action: "open" };
  }
  // The deadline moved later after this timer fired: its new timer decides.
  const cutoff = v2.cutoffOf(loop.plan);
  if (cutoff !== undefined && loop.state.now < cutoff) return { locked: false, action: "open" };
  const { place } = decideLoop(loop);
  const step = v2.lockStep(loop.input, place);
  if (step.action === "lock" && step.placeId !== undefined) {
    const organiserName = loop.input.people.find((p) => p.id === loop.row.organiserId)?.name ?? "The organiser";
    const c = v2.confirmLeader(place, organiserName, step.reason);
    if (c) {
      // The vote's own line, not `c.why`: confirmLeader adds "confirmed it", and at the timer nobody did.
      await lockLoop(tx, loop, { pitchId: c.placeId, reason: c.lockReason, why: lockedWhy(loop, { placeId: c.placeId, why: place.why }, null), by: null }, place);
      return { locked: true, how: c.lockReason };
    }
  }
  const lockAt = v2.lockAtOf(loop.plan);
  if (opts.trigger !== "organiser" && cutoff !== undefined && lockAt !== undefined && loop.state.now >= lockAt) {
    await lookAgain(tx, loop, start);
    // The organiser is asked as the vote closes and again at the lock time (once when they are the same), not at the later looks.
    const [asked] = await tx<{ n: number }[]>`select count(*)::int as n from public.notifications where type = 'plan_lock_prompt'
                                and user_id = ${loop.row.organiserId} and payload ->> 'planId' = ${planId} and created_at >= ${new Date(cutoff)}`;
    if (asked!.n >= (lockAt === cutoff ? 1 : 2)) return { locked: false, action: "open" };
  }
  if (step.action === "prompt" && loop.row.organiserId) {
    await tx`insert into public.notifications (user_id, type, payload)
             values (${loop.row.organiserId}, 'plan_lock_prompt', ${tx.json({ planId, prompt: step.prompt, pitchId: step.placeId ?? null })})`;
    return { locked: false, action: "prompt" };
  }
  return { locked: false, action: "open" };
}

export function requireHost(loop: Loop, by: string): void {
  if (by !== loop.row.organiserId && by !== loop.row.coOrganiserId)
    throw new ApiError(403, "forbidden", "Only the organiser or co-organiser can do that.");
}

export function requireLoopOpen(row: PlanRow): void {
  if (!isOpen(row.status)) throw new ApiError(409, "plan_closed", "This Plan is decided or closed. Votes and changes are off.");
}

/** Whether this person having said they are under 18 is one of the things ruling the place out. */
const ageMissingFor = (loop: Loop, pitchId: string, userId: string): boolean => loop.ageMissing.get(pitchId)?.includes(userId) ?? false;

/** What the card already says about the place: "That place is closed at the plan's time, so it can't be picked." */
const cantPick = (words: string[]): string =>
  `That place ${(words.length ? words : ["doesn't fit everyone's needs"]).map((w) => (w.startsWith("closed") ? `is ${w}` : w)).join(" and ")}, so it can't be picked.`;

/** Why a one-place plan can't start on this place, as this person may hear it. Size first: it is about the place, not a person. */
export function ruledOutWords(loop: Loop, pitchId: string, userId: string): string {
  const words = loop.limitWords.get(pitchId) ?? [];
  const size = loop.tooSmall.get(pitchId);
  if (size === undefined && ageMissingFor(loop, pitchId, userId)) return OWN_UNDER_18;
  // A closed place is said to be closed, as when it is picked.
  if (loop.closed.has(pitchId)) return cantPick(words);
  return size !== undefined ? `That place can't take a group of ${size}.` : "That place doesn't fit everyone's needs.";
}

function refusal(reason: "not_allowed" | "breaks_limit" | "not_open" | "unknown_place", loop: Loop, pitchId: string, by: string | null): ApiError {
  switch (reason) {
    case "not_allowed":
      return new ApiError(403, "forbidden", "Only the organiser or co-organiser can pick.");
    case "breaks_limit":
      if (by && !loop.tooSmall.has(pitchId) && ageMissingFor(loop, pitchId, by)) return new ApiError(409, "conflict", OWN_UNDER_18);
      return new ApiError(409, "conflict", cantPick(loop.limitWords.get(pitchId) ?? []));
    case "not_open":
      return new ApiError(409, "plan_closed", "This Plan is decided or closed.");
    case "unknown_place":
      return new ApiError(404, "not_found", "No such place in this Plan.");
  }
}

/**
 * The group-loop block of the Plan view, as `callerId` sees it (the card lines are per caller).
 * Only the organiser gets the count of places one limit is hiding ("One limit is hiding 5
 * places"), and never who or how much.
 */
export async function loopView(tx: Tx, planId: string, callerId: string) {
  const loop = await loadLoop(tx, planId);
  const t = loopTimes(loop.plan);
  const iso = (n: number | undefined) => (n !== undefined ? new Date(n).toISOString() : null);
  const slots = await tx<{ id: string; position: number; startsAt: Date }[]>`
    select id, position, starts_at from public.plan_slots where plan_id = ${planId} order by position`;
  const works = worksBySlot(loop);
  const [note] = await tx<{ thenNote: string | null }[]>`select then_note from public.plans where id = ${planId}`;
  // T39: while votes are hidden, nobody but the organiser sees the slot counts or the standing result.
  const hidden = loop.row.settings.hide_votes === true && isOpen(loop.row.status) && callerId !== loop.row.organiserId;
  const result = resultOf(loop);
  // The line names who decided. Not to a person across a block from them.
  if (result.reason && !hidden) {
    const stored = result.phase === "decided" && loop.stored?.line ? loop.stored : null;
    const quiet = await quietFor(tx, planId, callerId, !stored);
    if (quiet) {
      const lock = stored ? (await locksOf(tx, planId, "plan_results", [stored.id])).get(stored.id) : undefined;
      result.reason = quiet(result.reason, stored ? lock?.code ?? null : decideLoop(loop).place.why.code, lock?.by ?? null);
    }
  }
  const iDecide = isIDecide(loop.row) ? await iDecideView(tx, planId, callerId) : null;
  return {
    thenNote: note?.thenNote ?? null,
    mode: loop.row.mode,
    shape: loop.row.shape,
    headCount: loop.row.headCount,
    cutoff: iso(t.cutoff),
    lockAt: iso(t.lockAt),
    noWinner: noWinnerNow(loop, t.lockAt, callerId),
    rsvpBy: loop.row.rsvpBy ? loop.row.rsvpBy.toISOString() : iso(t.rsvpBy),
    lockReason: (loop.row.lockReason ?? null) as v2.LockReason | null,
    decidedPitchId: loop.row.decidedPitchId,
    slots: slots.map((s) => ({ id: s.id, position: s.position, startsAt: s.startsAt.toISOString(), ...(hidden ? {} : { works: works.get(s.id) ?? 0 }) })),
    limitHiding: callerId === loop.row.organiserId ? organiserLimitLine(loop.state) : null,
    card: await planCard(tx, loop.row, callerId),
    pitchUntil: loop.pitchUntil !== null ? new Date(loop.pitchUntil).toISOString() : null,
    // The next step's place would name the leader, so it goes too.
    result: hidden ? { ...result, winner: null, reason: null, runnerUp: null, next: { ...result.next, pitchId: null } } : result,
    pinnedNote: await pinnedNoteOf(tx, planId),
    nudgeable: callerId === loop.row.organiserId || callerId === loop.row.coOrganiserId ? await nudgeCount(tx, loop, callerId) : null,
    // T35: "Still coming?" for the caller, on a decided plan only.
    ...(["locked", "booking", "booked"].includes(loop.row.status) ? { stillComing: await memberStillComing(tx, planId, callerId) } : {}),
    ...(iDecide ? { iDecide } : {}),
  };
}
