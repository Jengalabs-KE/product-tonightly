/**
 * Guest-token routes (guest plan page v2). A guest has no account: a browser token (only its SHA-256
 * is stored in `plan_guests`) names one plan. Everything here runs with the service key, so each
 * query is scoped to the plan the link names, and the token must belong to that plan. Rules: the
 * comment in `packages/contracts/src/guests.ts`.
 *
 * Order of checks on every change: the link (404), then the token (401), then whether the plan
 * still takes it (409). The plan row is locked first, so a change cannot slip in beside a lock.
 */
import { GUEST_JOINS_PER_HOUR, ageLabel, eventStatusWord, voteTotalsVisible, type GuestCard, type GuestIDecide, type RouteName } from "@tonightly/contracts";
import { leaveOut18 } from "../../lib/age";
import { sha256, token } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError, bad, conflict, EndedLink } from "../../lib/errors";
import { handler, type Handler, type Handlers } from "../../lib/http";
import { GUEST, type Limit } from "../../lib/limits";
import { countingLinkMisses } from "../../lib/link-misses";
import type { Deps } from "../../deps";
import { askLimitChecks } from "../plans/list";
import { agentOff, ASK_CITY, OFF } from "../../lib/agent-pause";
import { askForPlan, type PlanSetting } from "../ask/guest";
import { calledOffFacts, calledOffLine } from "../plans/called-off";
import { addGuestPitch, guestSuggestState } from "../pitches/guest";
import { requireVoteOpen } from "../plans/flow";
import { toldWindow } from "../plans/booked-time";
import { closedIn, isOpen, lockPlanRow } from "../plans/engine";
import { CLOSED_WORDS } from "@tonightly/huddle-engine";
import { answerGuestStillComing, guestStillComing, keepMatchingStillComing, offerResizeAfterOut } from "../plans/night";
import { markHappened, nightHasOpened } from "../plans/happened";
import { suggest, requireSeen } from "../plans/i-decide";
import { decideLoop, loadLoop } from "../plans/loop";
import { guestIDecide, iDecideOf, isIDecide, READABLE_AFTER_END_MS, readIDecide, requireTime } from "../plans/i-decide-state";
import { deleteWords, guestWords, sayWords } from "../plans/i-decide-words";
import { queueLateCheck } from "../plans/routes";
import { answerSlots, clearSlotAnswers, hasSlots } from "../plans/slots";
import { CLOSED_STATUSES, goingCount, joinLine, leaveLine, positionOf, settleSeats, takeOfferedSeat, takeSeatOr } from "../plans/seats";

/** One answer for a wrong code and a link that has ended; `EndedLink` only keeps it out of the count of wrong codes. */
const GONE = [404, "link_gone", "This link is not working any more."] as const;
const wrongCode = () => new ApiError(...GONE);
const gone = () => new EndedLink(...GONE);
const badToken = () => new ApiError(401, "guest_token_invalid", "This browser is not on this plan.");
const votesClosed = () => new ApiError(409, "plan_closed", "This plan is decided. Votes are closed.");
const over = () => new ApiError(409, "plan_closed", "This plan is over. Answers are closed.");

/** A guest token is `gst_` and URL-safe characters (lib/crypto `token("gst", 24)`). */
const TOKEN = /^gst_[A-Za-z0-9_-]{20,64}$/;

/**
 * Plan/12 1.4: a light guest may say "I'm in" on a decided plan. No founder answer is recorded yet
 * (G3 decision D5). `takesAnswers` now takes decided plans too, so false alone closes nothing.
 */
const LATE_JOIN = true;

/**
 * At most GUEST_JOINS_PER_HOUR (contracts) link joins per plan per hour, counted under the plan row lock.
 * Every guest reaches the API through the page's own server, so an address limit would be one bucket for
 * the whole site. Refused in words that say when the oldest of them is an hour old and the next can join.
 *
 * Each join is counted as it happens, in the caller's transaction, so one that fails later counts for
 * nothing. The count is the plan's, not the guests' rows: a guest who deletes their data takes the row away.
 */
async function takeJoinRoom(tx: Tx, planId: string): Promise<void> {
  const [oldest] = await tx<{ wait: number }[]>`
    select ceil(extract(epoch from t + interval '1 hour' - now()))::int as wait
      from public.plan_guest_counts c cross join lateral unnest(c.joined_at) t
     where c.plan_id = ${planId} and t > now() - interval '1 hour'
     order by t desc offset ${GUEST_JOINS_PER_HOUR - 1} limit 1`;
  if (!oldest) {
    await tx`
      insert into public.plan_guest_counts as c (plan_id, joined_at) values (${planId}, array[now()])
      on conflict (plan_id) do update
        set joined_at = array(select t from unnest(c.joined_at) t where t > now() - interval '1 hour' order by t) || now()`;
    return;
  }
  const wait = Math.max(1, oldest.wait);
  const minutes = Math.ceil(wait / 60);
  throw new ApiError(429, "rate_limited", `Many people joined this plan in the last hour. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`, wait);
}

export interface PlanRow {
  id: string;
  status: GuestCard["status"];
  mode: GuestCard["mode"];
  shape: GuestCard["shape"];
  title: string | null;
  occasion: string | null;
  planDate: string | null;
  window: string | null;
  deadline: Date | null;
  organiser: string | null;
  decidedPitchId: string | null;
  settings: { anyone_with_link?: boolean; approval_needed?: boolean; loop?: string; hide_votes?: boolean; i_decide?: unknown };
  organiserId?: string | null;
  maxMembers: number;
  linkResetAt: Date | null;
  /** Set on a called-off plan only: who called it off, where the link may say so. */
  calledOffBy?: string | null;
}
export interface GuestRow { id: string; firstName: string; state: "invited" | "in" | "out"; joinApproved: boolean; createdAt: Date; kind?: "light" | "named" }

const OPEN = ["gathering", "voting"];
const DECIDED = ["locked", "booking", "booked"];

/**
 * Can this plan still take a guest's join, answer or name? Every plan that gets past `loadPlan` is
 * on the group loop, so open plans and decided ones (locked, booking, booked) can, as for members.
 * A happened plan takes none. Votes are open on OPEN only (and never on RSVP or pick-a-time plans).
 */
const takesAnswers = (p: Pick<PlanRow, "status">): boolean => OPEN.includes(p.status) || DECIDED.includes(p.status);

/** A join, a claim or "I'm in": whatever takes answers, and a decided plan too (late joiner). */
const takesIn = (p: Pick<PlanRow, "status" | "shape">): boolean =>
  takesAnswers(p) || (LATE_JOIN && DECIDED.includes(p.status));

/**
 * The plan a link names. No such plan, a party, a plan not on the group loop, a draft, an expired
 * one, or the link switched off: all the same 404, for token holders too. `forUpdate`
 * locks the plan row, so a change cannot slip in beside a lock.
 *
 * `reading` also opens a called-off plan, so everyone who opened the link sees that it is off, until two
 * days after its end. A change on it is 409 with the same words; anything else that reads (the album,
 * the bill) is gone, except on an "I decide" plan.
 *
 * An "I decide" plan (plan/25) ends its link two days after the start time, when the plan expires. A plan
 * that happened keeps its page.
 */
export async function loadPlan(tx: Tx, code: string, forUpdate = false, reading = false): Promise<PlanRow> {
  const [p] = await tx<PlanRow[]>`
    select p.id, p.status, p.mode, p.shape, p.title, p.occasion, p.plan_date::text as plan_date,
           (${toldWindow(tx, "p")})::text as "window", p.deadline,
           case when u.deleted_at is null then u.first_name end as organiser, p.organiser_id, p.decided_pitch_id, p.settings, p.max_members, p.link_reset_at
      from public.plans p left join public.users u on u.id = p.organiser_id
     where p.link_code = ${code} and p.kind = 'plan' ${forUpdate ? tx`for update of p` : tx``}`;
  if (!p) throw wrongCode();
  const asked = isIDecide(p);
  if (p.status === ("draft" as string) || p.status === "expired") throw gone();
  if (asked && p.status !== "happened" && endOf(p) + READABLE_AFTER_END_MS <= Date.now()) throw gone();
  if (p.settings.loop !== "v2" || p.settings.anyone_with_link !== true) throw gone();
  if (p.status === "cancelled") {
    const off = await calledOffFacts(tx, p.id);
    if (!off.readable) throw gone();
    // A vote plan's album and bill are gone; a change on it, and anything on an "I decide" one, is told why.
    if (!reading && !asked && !forUpdate) throw gone();
    if (!reading) throw new ApiError(409, "plan_closed", calledOffLine(off.by));
    p.calledOffBy = off.by;
  }
  return p;
}

/** When the plan's window ends; a plan with none never does. */
const endOf = (p: Pick<PlanRow, "window">): number => {
  const w = windowOf(p.window);
  return w ? Date.parse(w.end) : Infinity;
};

const NO_VOTE = "There is no vote on this one: say yes or no, or suggest something.";

/** plan/25: a yes (or a place on the page to suggest from) needs room. People who said no take none. */
async function requireRoom(tx: Tx, p: PlanRow, except: string | null = null): Promise<void> {
  const [n] = await tx<{ n: number }[]>`
    select (select count(*) from public.plan_members where plan_id = ${p.id} and state <> 'out')::int
         + (select count(*) from public.plan_guests where plan_id = ${p.id} and state <> 'out' and id is distinct from ${except}::uuid)::int as n`;
  if (n!.n >= p.maxMembers) throw new ApiError(409, "plan_full", `This plan is full (${p.maxMembers} people).`);
}

/** ps34 T40: the guest behind a plan link and token, for the guest's Square up (modules/squareup). */
export async function guestByLink(tx: Tx, code: string, header: string | undefined): Promise<{ planId: string; guestId: string; firstName: string }> {
  const p = await loadPlan(tx, code);
  const g = await loadGuest(tx, p, header);
  if (!g) throw badToken();
  return { planId: p.id, guestId: g.id, firstName: g.firstName };
}

/**
 * The guest the token names on this plan, or null with no header (a reader with the link alone).
 * A header that is not a token, a token of another plan, a removed guest, or a token from before
 * the link was reset: 401, on reads too.
 */
export async function loadGuest(tx: Tx, p: PlanRow, header: string | undefined): Promise<GuestRow | null> {
  if (header === undefined) return null;
  if (!TOKEN.test(header)) throw badToken();
  const [g] = await tx<GuestRow[]>`
    select id, kind, first_name, state, join_approved, created_at from public.plan_guests
     where plan_id = ${p.id} and token_hash = ${sha256(header)}`;
  if (!g) throw badToken();
  // A named guest's row can be older than their claim; a reset clears their token instead.
  if (g.kind === "light" && p.linkResetAt && g.createdAt < p.linkResetAt) throw badToken();
  return g;
}

/** A Postgres range ("2026-12-05 19:00:00+00") as ISO start and end. */
export function windowOf(w: string | null): GuestCard["window"] {
  const m = w ? /^[[(]"?([^",]+)"?,"?([^",)\]]+)"?[)\]]$/.exec(w) : null;
  if (!m) return null;
  const iso = (t: string) => Date.parse(t.trim().replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
  const [s, e] = [iso(m[1]!), iso(m[2]!)];
  return Number.isNaN(s) || Number.isNaN(e) ? null : { start: new Date(s).toISOString(), end: new Date(e).toISOString() };
}

const words = (s: string | null): string | null => (s ? s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : null);

/** The plan's own name when it has one; else the occasion ("Dinner"). */
const cardTitle = (p: PlanRow): string | null => p.title?.trim() || words(p.occasion);

/** The closing time has passed on a vote over places, and as the votes stand none of them can win. */
async function timeUpWithNoWinner(tx: Tx, p: PlanRow): Promise<boolean> {
  if (!OPEN.includes(p.status) || !p.deadline || p.deadline.getTime() > Date.now() || isIDecide(p)) return false;
  if (p.shape !== "pick_place" && p.shape !== "pick_both") return false;
  return decideLoop(await loadLoop(tx, p.id)).place.status === "nothing_passes";
}

/** plan/25: where an "I decide" plan is, for a guest who said yes to it as it stands and once it is on. */
async function whereFor(tx: Tx, p: PlanRow, g: GuestRow | null, d: GuestIDecide): Promise<GuestIDecide["where"]> {
  if (d.phase !== "on" || d.calledOff || d.askAgain || !g || g.state !== "in" || !g.joinApproved || !p.decidedPitchId) return undefined;
  const [w] = await tx<{ address: string | null; lat: number | null; lng: number | null }[]>`
    select pl.address, extensions.st_y(pl.location::extensions.geometry) as lat, extensions.st_x(pl.location::extensions.geometry) as lng
      from public.pitches pi
      left join public.events ev on ev.id = pi.event_id and private.event_is_live(ev.id)
      join public.places pl on pl.id = coalesce(pi.place_id, ev.place_id) and private.place_is_live(pl.id)
     where pi.id = ${p.decidedPitchId}`;
  return w ? { address: w.address, lat: w.lat, lng: w.lng } : undefined;
}

/** A vote plan that was called off, for whoever still holds its link. */
const offCard = (p: PlanRow, g: GuestRow | null): GuestCard => ({
  planId: p.id, status: p.status, mode: p.mode, shape: p.shape, title: cardTitle(p), area: null, date: p.planDate,
  window: windowOf(p.window), cutoff: null, organiser: p.calledOffBy ?? null, inCount: 0, options: [], winner: null,
  you: g ? { firstName: g.firstName, state: g.state } : null, names: null, plusGuests: 0,
});

/** The card for this guest. Out guests (members or guests) are left out of every count. */
export async function buildCard(deps: Deps, tx: Tx, p: PlanRow, g: GuestRow | null): Promise<GuestCard> {
  // A called-off vote says so and nothing else: no places, no counts, no names.
  if (p.status === "cancelled" && !isIDecide(p)) return offCard(p, g);
  // A hidden or taken-down place, event or thing to do joins to nothing: no name, so it is gone.
  const opts = await tx<{ pitchId: string; targetId: string; name: string | null; category: string | null; locality: string | null; eventStatus: string | null; placeStatus: string | null; ageLimit: number | null }[]>`
    select pi.id as pitch_id, coalesce(pi.place_id, pi.event_id, pi.activity_id) as target_id, coalesce(pl.name, ev.title, ac.title) as name, pl.category, coalesce(pl.locality, vp.locality) as locality,
           ev.status as event_status, pl.status as place_status,
           greatest(pl.age_limit, ev.age_limit, vp.age_limit, ac.age_limit, (select ap.age_limit from public.places ap where ap.id = ac.place_id))::int as age_limit
      from public.pitches pi
      left join public.places pl on pl.id = pi.place_id and private.place_is_live(pl.id)
      left join public.events ev on ev.id = pi.event_id and private.event_is_live(ev.id)
      left join public.places vp on vp.id = ev.place_id and private.place_is_live(vp.id)
      left join public.activities ac on ac.id = pi.activity_id and private.activity_is_listed(ac.id)
     where pi.plan_id = ${p.id} and pi.status = 'active' order by pi.created_at, pi.id`;
  const tally = await tx<{ pitchId: string; value: "in" | "maybe" | "pass"; n: number }[]>`
    select v.pitch_id, v.value, count(*)::int as n from public.votes v
     where v.plan_id = ${p.id} and (
       (v.user_id is not null and exists (select 1 from public.plan_members m
          where m.plan_id = v.plan_id and m.user_id = v.user_id and m.join_approved and m.state <> 'out'))
       or (v.guest_id is not null and exists (select 1 from public.plan_guests x
          where x.plan_id = v.plan_id and x.id = v.guest_id and x.join_approved and x.state <> 'out')))
       and v.value in ('in', 'maybe', 'pass')
     group by v.pitch_id, v.value`;
  const mineRows = g
    ? await tx<{ pitchId: string; value: "in" | "maybe" | "pass"; kind: string }[]>`
        select pitch_id, value, kind from public.votes where plan_id = ${p.id} and guest_id = ${g.id}`
    : [];
  const [n] = await tx<{ n: number }[]>`
    select (select count(*) from public.plan_members m where m.plan_id = ${p.id} and m.join_approved and m.state = 'in')::int
         + (select count(*) from public.plan_guests x where x.plan_id = ${p.id} and x.join_approved and x.state = 'in')::int as n`;

  // plan/25: one place, no vote. The organiser's name is on the link only if they agreed to it.
  const mark = iDecideOf(p);
  const asked = mark ? await readIDecide(tx, p.id) : null;
  const hideOrganiser = mark !== null && !mark.show_name;

  let names: string[] | null = null;
  let plus = 0;
  if (g && g.state === "in" && g.joinApproved && p.status !== "cancelled") {
    const rows = await tx<{ n: string }[]>`
      select u.first_name as n from public.plan_members m join public.users u on u.id = m.user_id
       where m.plan_id = ${p.id} and m.join_approved and m.state = 'in' and u.first_name is not null and u.deleted_at is null
         ${hideOrganiser ? tx`and m.user_id is distinct from ${p.organiserId ?? null}::uuid` : tx``}
      union all
      select x.first_name from public.plan_guests x
       where x.plan_id = ${p.id} and x.join_approved and x.state = 'in' and (x.kind = 'light' or x.they_know)`;
    names = rows.map((r) => r.n).sort();
    const [h] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.plan_guests x
       where x.plan_id = ${p.id} and x.join_approved and x.state = 'in' and x.kind = 'named' and not x.they_know`;
    plus = h!.n;
  }

  const decided = ["locked", "booking", "booked", "happened"].includes(p.status);
  // Totals follow the one rule (voteTotalsVisible), for a guest of this plan; the link alone shows none. An out guest's own
  // pick is not counted (answer out clears it), so `picked` follows the live row. Their own votes
  // are not shown back as theirs while they are out: they stopped counting.
  // T39: with votes hidden until the vote closes, a guest sees no counts while it is open.
  // Calling the plan off does not open them.
  const votesHidden = p.settings.hide_votes === true && (OPEN.includes(p.status) || p.status === "cancelled");
  const showTotals = g !== null && voteTotalsVisible({ voted: mineRows.length > 0, decided, hidden: votesHidden });
  const out = g?.state === "out";
  // The same fact the members' cards show, while the plan is still ahead.
  const at = takesAnswers(p) ? windowOf(p.window) : null;
  const closed = at ? await closedIn(tx, opts.flatMap((o) => (o.name === null ? [] : [o.targetId])), { start: Date.parse(at.start), end: Date.parse(at.end) }) : null;
  const closedWord = (id: string) => { const c = closed?.get(id); return c ? words(CLOSED_WORDS[c]) : null; };
  const cardOpts = opts.map((o) => {
    const mine = out ? undefined : mineRows.find((m) => m.pitchId === o.pitchId);
    const c = (v: string) => tally.find((t) => t.pitchId === o.pitchId && t.value === v)?.n ?? 0;
    return {
      pitchId: o.pitchId,
      name: o.name ?? "No longer listed",
      // U2: "Cancelled", "Postponed" or "Sold out" comes first, then "Closed at the plan's time".
      meta: [eventStatusWord(o.eventStatus) ?? closedWord(o.targetId), words(o.category), ageLabel(o.ageLimit)].filter(Boolean).join(" · ") || null,
      photoUrl: null,
      counts: showTotals ? { in: c("in"), maybe: c("maybe"), pass: c("pass") } : null,
      mine: mine?.value ?? null,
      picked: mine?.kind === "pick",
      ...(o.name === null ? { gone: true as const } : {}),
    };
  });
  const win = decided && p.decidedPitchId ? cardOpts.find((o) => o.pitchId === p.decidedPitchId) : undefined;
  const slots = hasSlots(p.shape) ? await slotsOf(tx, p, g, votesHidden) : undefined;
  const seats = await guestSeats(tx, p.id, g);

  const chips = !g && p.settings.approval_needed !== true && takesIn(p)
    ? await tx<{ chipId: string; firstName: string }[]>`
        select id as chip_id, first_name from public.plan_guests
         where plan_id = ${p.id} and kind = 'named' and they_know and token_hash is null and join_approved
         order by created_at, id`
    : [];

  // pxneworg: the organiser this guest knew has gone and someone else runs the plan.
  const [handed] = g && takesAnswers(p)
    ? await tx`select 1 from public.plan_changes where plan_id = ${p.id} and what = 'organiser' and created_at > ${g.createdAt} limit 1`
    : [];

  const idecide = asked ? guestIDecide(asked, g?.id ?? null) : null;
  const where = idecide ? await whereFor(tx, p, g, idecide) : undefined;
  const noWinner = await timeUpWithNoWinner(tx, p);

  return {
    ...(chips.length > 0 ? { chips: [...chips] } : {}),
    planId: p.id,
    status: p.status,
    mode: p.mode,
    shape: p.shape,
    title: cardTitle(p),
    // U10: once decided, the area is the winner's own (or not said), never another option's.
    area: (win ? opts.find((o) => o.pitchId === win.pitchId) : opts.find((o) => o.locality))?.locality ?? null,
    date: p.planDate,
    window: windowOf(p.window),
    cutoff: p.deadline ? p.deadline.toISOString() : null,
    organiser: hideOrganiser ? null : p.status === "cancelled" ? (p.calledOffBy ?? null) : p.organiser,
    inCount: n!.n,
    options: cardOpts,
    winner: win ? { pitchId: win.pitchId, name: win.name, meta: win.meta, photoUrl: null, why: null, eventStatus: opts.find((o) => o.pitchId === win.pitchId)?.eventStatus ?? null, placeStatus: opts.find((o) => o.pitchId === win.pitchId)?.placeStatus ?? null } : null,
    you: g ? { firstName: g.firstName, state: g.state } : null,
    names,
    plusGuests: plus,
    ...(slots ? { slots } : {}),
    suggest: await guestSuggestState(tx, p.id, g),
    // T35: a guest with a token sees "Still coming?" on a decided plan once it is open.
    ...(g && g.joinApproved && DECIDED.includes(p.status) ? { stillComing: await guestStillComing(tx, p.id, g.id, g.state) } : {}),
    ...(votesHidden ? { votesHidden: true } : {}),
    ...(handed ? { newOrganiser: true as const } : {}),
    ...(seats ? { seats } : {}),
    ...(noWinner ? { timeUpNoWinner: true as const } : {}),
    ...(asked ? { iDecide: { ...idecide!, ...(where ? { where } : {}), words: await guestWords(tx, p.id, asked, g?.id ?? null, deps.config.iDecideWords) } } : {}),
  };
}

/** T36: "Most people" on the guest page: counts and this guest's own place in line, never who. */
async function guestSeats(tx: Tx, planId: string, g: GuestRow | null): Promise<GuestCard["seats"] | null> {
  const [s] = await tx<{ seatLimit: number | null; waiting: number; status: string }[]>`
    select p.seat_limit, p.status, (select count(*)::int from public.plan_seat_line l where l.plan_id = p.id) as waiting
      from public.plans p where p.id = ${planId}`;
  if (!s || CLOSED_STATUSES.includes(s.status) || (s.seatLimit === null && s.waiting === 0)) return null;
  return {
    limit: s.seatLimit,
    going: await goingCount(tx, planId),
    waiting: s.waiting,
    you: g ? await positionOf(tx, planId, { guestId: g.id }) : null,
  };
}

/**
 * The time slots on a "when?" plan, in order. The count per slot is people who are in (approved
 * members and light guests) and said it works; it shows only after this guest's own tap, so the
 * list is not read top-down. An out guest's taps do not count and are not shown back as theirs.
 */
async function slotsOf(tx: Tx, p: PlanRow, g: GuestRow | null, hidden = false): Promise<NonNullable<GuestCard["slots"]>> {
  const rows = await tx<{ id: string; startsAt: Date; works: number; mine: boolean }[]>`
    select s.id, s.starts_at,
           (select count(*)::int from public.plan_slot_answers a
             where a.slot_id = s.id and a.works and (
               (a.user_id is not null and exists (select 1 from public.plan_members m
                  where m.plan_id = a.plan_id and m.user_id = a.user_id and m.join_approved and m.state = 'in'))
               or (a.guest_id is not null and exists (select 1 from public.plan_guests x
                  where x.plan_id = a.plan_id and x.id = a.guest_id and x.join_approved and x.state = 'in' and x.kind = 'light')))) as works,
           ${g ? tx`exists (select 1 from public.plan_slot_answers a where a.slot_id = s.id and a.works and a.guest_id = ${g.id})` : tx`false`} as mine
      from public.plan_slots s where s.plan_id = ${p.id} order by s.position`;
  const out = g?.state === "out";
  const answered = !out && !hidden && rows.some((r) => r.mine);
  return rows.map((r) => ({
    slotId: r.id,
    startsAt: r.startsAt.toISOString(),
    works: answered ? r.works : null,
    mine: !out && r.mine,
  }));
}

/**
 * A change: the link works, the token is a guest of this plan, and the plan still takes it. A vote
 * needs the plan open; an answer or a name also works on a decided plan (see `takesAnswers`);
 * "I'm in" is checked with `takesIn`.
 * Locks the plan row, then the guest row.
 */
async function asGuest(tx: Tx, code: string, header: string | undefined, what: "vote" | "answer" | "in" | "slots"): Promise<{ p: PlanRow; g: GuestRow }> {
  const p = await loadPlan(tx, code, true);
  const g = await loadGuest(tx, p, header);
  if (!g) throw badToken();
  requireTime(p, endOf(p));
  if (what === "vote") {
    if (isIDecide(p)) throw conflict("conflict", NO_VOTE);
    if (p.shape === "rsvp" || p.shape === "pick_time") throw conflict("conflict", "This plan has one place: just say you're in.");
    if (p.status === "happened") throw over();
    if (!OPEN.includes(p.status)) throw votesClosed();
  } else if (what === "slots") {
    // Slots are for the "when?" plans (shapes B and C) and, like votes, only while the plan is open.
    if (!hasSlots(p.shape)) throw conflict("conflict", "This plan has no time slots to answer.");
    if (p.status === "happened") throw over();
    if (!OPEN.includes(p.status)) throw votesClosed();
  } else if (!(what === "in" ? takesIn(p) : takesAnswers(p))) throw over();
  await tx`select 1 from public.plan_guests where id = ${g.id} for update`;
  return { p, g };
}

/** A guest on this plan, for a route that reads: the link works and the token is theirs. */
async function reading(tx: Tx, code: string, header: string | undefined): Promise<{ p: PlanRow; g: GuestRow }> {
  const p = await loadPlan(tx, code);
  const g = await loadGuest(tx, p, header);
  if (!g) throw badToken();
  if (p.status === "happened") throw over();
  return { p, g };
}

/** The plan's own area and time, and nothing about any person. */
async function settingOf(tx: Tx, p: PlanRow): Promise<PlanSetting> {
  const [s] = await tx<{ area: string | null; start: Date | null; end: Date | null }[]>`
    select coalesce(a.name,
             (select pl.locality from public.pitches pi join public.places pl on pl.id = pi.place_id
               where pi.plan_id = p.id and pi.status = 'active' and pl.locality is not null
               order by pi.created_at, pi.id limit 1)) as area,
           lower(${toldWindow(tx, "p")}) as start,
           upper(${toldWindow(tx, "p")}) as "end"
      from public.plans p left join public.areas a on a.id = p.area_id
     where p.id = ${p.id}`;
  return { planId: p.id, area: s!.area, start: s!.start, end: s!.end, date: p.planDate };
}

/** Counts one hit; over the limit it throws 429 with words a guest understands. */
async function allow(deps: Deps, limits: readonly Limit[], subject: string, message: string): Promise<void> {
  try {
    await deps.limiter.hit(limits, subject);
  } catch (e) {
    if (e instanceof ApiError && e.code === "rate_limited") throw new ApiError(429, "rate_limited", message, e.retryAfterSeconds);
    throw e;
  }
}

type LimitsRow = { diet: string[]; allergies: string[]; maxSpendMinor: number | null; currency: string | null; cantTravelAreas: string[] };
type LimitsBody = { diet?: string[]; allergies?: string[]; maxSpendMinor?: number | null; currency?: string | null; cantTravelAreaIds?: string[]; consent?: boolean };

/** The guest's own limits, or null when none are kept. Only ever read for the token's own guest. */
async function readGuestLimits(tx: Tx, guestId: string) {
  const [l] = await tx<LimitsRow[]>`
    select diet, allergies, max_spend_minor, currency, cant_travel_areas
      from public.plan_guest_limits where guest_id = ${guestId}`;
  if (!l) return null;
  return { diet: l.diet, allergies: l.allergies, maxSpendMinor: l.maxSpendMinor, currency: l.currency, cantTravelAreaIds: l.cantTravelAreas };
}

/**
 * Sets, changes or clears a guest's limits. A guest's limits count exactly as a member's. Keeping a
 * need needs their yes (consent: true); clearing never does. Nothing left means no row is kept.
 */
async function saveGuestLimits(tx: Tx, p: PlanRow, guestId: string, body: LimitsBody): Promise<void> {
  // One edit at a time per guest, so two quick saves cannot lose one (the first save has no limits row to lock).
  await tx`select 1 from public.plan_guests where id = ${guestId} for update`;
  const [cur] = await tx<LimitsRow[]>`
    select diet, allergies, max_spend_minor, currency, cant_travel_areas from public.plan_guest_limits where guest_id = ${guestId}`;
  const next = {
    diet: body.diet ?? cur?.diet ?? [],
    allergies: body.allergies ?? cur?.allergies ?? [],
    maxSpendMinor: body.maxSpendMinor !== undefined ? body.maxSpendMinor : (cur?.maxSpendMinor ?? null),
    currency: body.currency !== undefined ? body.currency : (cur?.currency ?? null),
    cantTravelAreas: body.cantTravelAreaIds ?? cur?.cantTravelAreas ?? [],
  };
  const any = next.diet.length > 0 || next.allergies.length > 0 || next.maxSpendMinor !== null || next.cantTravelAreas.length > 0;
  if (!any) {
    await tx`delete from public.plan_guest_limits where guest_id = ${guestId}`;
    return;
  }
  if (body.consent !== true && !cur)
    throw new ApiError(403, "consent_needed", "Say yes to keeping this for this plan first.");
  if (body.consent === false) throw new ApiError(403, "consent_needed", "Say yes to keeping this for this plan first.");
  await tx`
    insert into public.plan_guest_limits (guest_id, plan_id, diet, allergies, max_spend_minor, currency, cant_travel_areas, consented_at)
    values (${guestId}, ${p.id}, ${next.diet}, ${next.allergies}, ${next.maxSpendMinor}, ${next.currency}, ${next.cantTravelAreas}, now())
    on conflict (guest_id) do update set diet = excluded.diet, allergies = excluded.allergies, max_spend_minor = excluded.max_spend_minor,
      currency = excluded.currency, cant_travel_areas = excluded.cant_travel_areas, updated_at = now(),
      consented_at = case when ${body.consent === true}::boolean then now() else public.plan_guest_limits.consented_at end`;
}

const linkHandlers = {
  getGuestLimits: handler("getGuestLimits", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const { g } = await reading(tx, params.linkCode, c.req.header("x-guest-token"));
      return { limits: await readGuestLimits(tx, g.id) };
    })),

  putGuestLimits: handler("putGuestLimits", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
      await saveGuestLimits(tx, p, g.id, body);
      // A new need may rule out a place already on the list: ask about it, like a member's change does.
      await askLimitChecks(tx, p.id);
      return { limits: await readGuestLimits(tx, g.id) };
    })),

  deleteGuestLimits: handler("deleteGuestLimits", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const { g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
      await tx`delete from public.plan_guest_limits where guest_id = ${g.id}`;
      return { limits: null };
    })),

  getGuestPlan: handler("getGuestPlan", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode, false, true);
      const g = await loadGuest(tx, p, c.req.header("x-guest-token"));
      return buildCard(deps, tx, p, g);
    })),

  joinGuestPlan: handler("joinGuestPlan", ({ deps, params, body }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode, true);
      // The member rule (joinPlan): a group-loop plan also takes a late joiner once decided.
      if (!takesIn(p)) throw over();
      requireTime(p, endOf(p));
      const asked = isIDecide(p);
      if (body?.state !== undefined && !asked) throw bad("Say your answer after you join this plan.");
      if (asked) requireSeen(p, body?.rev);
      // Nothing tells the organiser a guest is waiting yet, so a held guest could stay held: refuse first.
      if (p.settings.approval_needed === true) throw new ApiError(409, "join_needs_approval", "Ask the organiser to add you.");
      await takeJoinRoom(tx, p.id);
      const [c] = await tx<{ n: number }[]>`
        select (select count(*) from public.plan_members where plan_id = ${p.id})::int
             + (select count(*) from public.plan_guests where plan_id = ${p.id})::int as n`;
      // plan/25: a No needs no room, so a full plan still hears it.
      const first = asked ? (body?.state ?? "in") : "in";
      if (asked) {
        if (first !== "out") await requireRoom(tx, p);
      } else if (c!.n >= p.maxMembers) throw new ApiError(409, "plan_full", `A plan has at most ${p.maxMembers} people.`);
      const tok = token("gst", 24);
      const add = (t: Tx, state: "in" | "out" | "invited") => t<GuestRow[]>`
        insert into public.plan_guests (plan_id, kind, first_name, token_hash, state, joined_via, join_approved, answered_at)
        values (${p.id}, 'light', ${body?.firstName ?? "Guest"}, ${sha256(tok)}, ${state}, 'link', true, now())
        returning id, first_name, state, join_approved, created_at`;
      let g: GuestRow | undefined;
      // T36: with its most people going, the guest joins and waits in line for a seat.
      if (first !== "in") [g] = await add(tx, first);
      else if (!(await takeSeatOr(tx, async (sp) => { [g] = await add(sp, "in"); }))) {
        [g] = await add(tx, "invited");
        await joinLine(tx, p.id, { guestId: g!.id });
      }
      if (body?.limits) await saveGuestLimits(tx, p, g!.id, body.limits);
      return { token: tok, card: await buildCard(deps, tx, p, g!) };
    })),

  voteGuestPlan: handler("voteGuestPlan", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "vote");
      // ps34 (F20): while join and pitch runs, nobody votes.
      if (p.mode === "open") await requireVoteOpen(tx, { mode: p.mode, settings: p.settings as Record<string, unknown> });
      const [pitch] = await tx`select 1 from public.pitches where id = ${body.pitchId} and plan_id = ${p.id} and status = 'active'
                                  and (place_id is null or private.place_is_live(place_id))
                                  and (event_id is null or private.event_is_live(event_id))
                                  and (activity_id is null or private.activity_is_listed(activity_id))`;
      if (!pitch) throw bad("That option is not on this plan.");
      // An out guest comes back with In, and only In: Maybe or Pass would be a vote that does not count.
      if (g.state === "out" && body.value !== "in") throw conflict("conflict", "You said you can't make it. Tap I'm in to vote.");
      if (p.mode === "simple") {
        // One tap is the RSVP and the pick: In moves the pick; anything else clears it.
        await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id}
                    and (kind = 'pick' or pitch_id = ${body.pitchId})`;
        if (body.value === "in") {
          await tx`insert into public.votes (pitch_id, plan_id, guest_id, value, kind, via)
                   values (${body.pitchId}, ${p.id}, ${g.id}, 'in', 'pick', 'guest_page')`;
        }
      } else {
        await tx`insert into public.votes (pitch_id, plan_id, guest_id, value, kind, via)
                 values (${body.pitchId}, ${p.id}, ${g.id}, ${body.value}, 'vote', 'guest_page')
                 on conflict (pitch_id, guest_id) where guest_id is not null do update set value = excluded.value`;
      }
      if (body.value === "in" && g.state !== "in") {
        // T36: with the most people going the vote still counts; the guest waits in line.
        if (await takeSeatOr(tx, (sp) => sp`update public.plan_guests set state = 'in', answered_at = now(), updated_at = now() where id = ${g.id}`))
          g.state = "in";
        else await joinLine(tx, p.id, { guestId: g.id });
      }
      await queueLateCheck(tx, p.id);
      return buildCard(deps, tx, p, g);
    })),

  answerGuestSlots: handler("answerGuestSlots", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "slots");
      // Like a vote of In, a tap marks the guest in and brings an out guest back. An empty list
      // clears the taps and leaves their answer as it is.
      if (body.slotIds.length > 0 && g.state !== "in") {
        if (await takeSeatOr(tx, (sp) => sp`update public.plan_guests set state = 'in', answered_at = now(), updated_at = now() where id = ${g.id}`))
          g.state = "in";
        else await joinLine(tx, p.id, { guestId: g.id });
      }
      await answerSlots(tx, p.id, { guestId: g.id }, body.slotIds);
      return buildCard(deps, tx, p, g);
    })),

  answerGuestPlan: handler("answerGuestPlan", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), body.state === "in" ? "in" : "answer");
      if (isIDecide(p)) {
        requireSeen(p, body.rev);
        if (body.state === "in" && g.state === "out") await requireRoom(tx, p, g.id);
      }
      // A claim never marks a name out (plan/12 1.4): only the organiser removes a name.
      if (body.state === "out" && g.kind === "named")
        throw conflict("conflict", "The organiser added your name. Ask them if you can't make it.");
      // "Out" clears the pick, also after the lock, and the counts leave out an out guest's votes (see buildCard).
      if (body.state === "out") {
        await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id} and kind = 'pick'`;
        // Their time-slot taps go too, so saying "in" again keeps no old tap (as with the pick).
        await clearSlotAnswers(tx, p.id, { guestId: g.id });
      }
      // T35: Can't on a decided plan drops the head count and offers the resize, as for a member.
      if (body.state === "out" && g.state !== "out" && DECIDED.includes(p.status)) await offerResizeAfterOut(tx, await lockPlanRow(tx, p.id, true), g.id);
      const was = g.state;
      // T36: "I'm in" with the plan's most people going puts the guest in line; their answer stays.
      const seated = await takeSeatOr(tx, (sp) =>
        sp`update public.plan_guests set state = ${body.state}, answered_at = now(), updated_at = now() where id = ${g.id}`);
      if (!seated) {
        // Waiting in line for "I'm in": an old "No" to "Still coming?" no longer holds.
        await keepMatchingStillComing(tx, p.id, { guestId: g.id }, body.state);
        await joinLine(tx, p.id, { guestId: g.id });
        return buildCard(deps, tx, p, g);
      }
      await keepMatchingStillComing(tx, p.id, { guestId: g.id }, body.state);
      g.state = body.state;
      if (body.state === "out") await leaveLine(tx, p.id, { guestId: g.id });
      if (was === "in" && body.state !== "in") await settleSeats(tx, p.id);
      if (isOpen(p.status)) await queueLateCheck(tx, p.id);
      return buildCard(deps, tx, p, g);
    })),

  // plan/25: another time or another listed place, for the organiser to take or leave.
  suggestGuestPlan: handler("suggestGuestPlan", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
      if (!g.joinApproved) throw new ApiError(409, "join_needs_approval", "Ask the organiser to add you.");
      await suggest(tx, p.id, g.id, body);
      return buildCard(deps, tx, p, g);
    })),

  sayGuestWords: handler("sayGuestWords", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
      if (!g.joinApproved) throw new ApiError(409, "join_needs_approval", "Ask the organiser to add you.");
      await sayWords(tx, p.id, g.id, body.text, deps.config.iDecideWords);
      return buildCard(deps, tx, p, g);
    })),

  // Their own words, whatever they answered and however the plan stands, for as long as the link opens it.
  deleteGuestWords: handler("deleteGuestWords", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode, true, true);
      const g = await loadGuest(tx, p, c.req.header("x-guest-token"));
      if (!g) throw badToken();
      await deleteWords(tx, g.id);
      return buildCard(deps, tx, p, g);
    })),

  takeGuestSeat: handler("takeGuestSeat", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "in");
      await takeOfferedSeat(tx, p.id, { guestId: g.id });
      g.state = "in";
      return buildCard(deps, tx, p, g);
    })),

  leaveGuestLine: handler("leaveGuestLine", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
      if (!(await leaveLine(tx, p.id, { guestId: g.id }))) throw new ApiError(404, "not_found", "You're not in line for this plan.");
      await settleSeats(tx, p.id);
      return buildCard(deps, tx, p, g);
    })),

  // T35: "Still coming? Yes / No / Late" from the guest's own link. Rules: plans/night.ts.
  answerGuestStillComing: handler("answerGuestStillComing", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
      if (!g.joinApproved) throw conflict("conflict", "The organiser has not let you in yet.");
      await answerGuestStillComing(tx, p.id, g, body.answer);
      const [now] = await tx<GuestRow[]>`select id, first_name, state, join_approved, created_at, kind from public.plan_guests where id = ${g.id}`;
      return buildCard(deps, tx, p, now!);
    })),

  claimGuestName: handler("claimGuestName", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode, true);
      if (await loadGuest(tx, p, c.req.header("x-guest-token"))) throw conflict("conflict", "You're already on this plan.");
      if (!takesIn(p)) throw over();
      requireTime(p, endOf(p));
      // A claim is not checked against anyone, so it must not get past the organiser's approval.
      if (p.settings.approval_needed === true) throw new ApiError(409, "join_needs_approval", "Ask the organiser to add you.");
      const [chip] = await tx<{ claimed: boolean }[]>`
        select token_hash is not null as claimed from public.plan_guests
         where plan_id = ${p.id} and id = ${body.chipId} and kind = 'named' and they_know and join_approved for update`;
      if (!chip) throw new ApiError(404, "not_found", "That name isn't on this plan.");
      if (chip.claimed) throw conflict("conflict", "Someone already joined with that name. Ask the organiser.");
      const tok = token("gst", 24);
      await tx`update public.plan_guests set token_hash = ${sha256(tok)}, joined_via = 'name_chip', answered_at = now(), updated_at = now()
                where id = ${body.chipId}`;
      // T36: the name is theirs either way; with the most people going they wait in line for a seat.
      if (!(await takeSeatOr(tx, (sp) => sp`update public.plan_guests set state = 'in', updated_at = now() where id = ${body.chipId}`)))
        await joinLine(tx, p.id, { guestId: body.chipId });
      const [g] = await tx<GuestRow[]>`
        select id, first_name, state, join_approved, created_at from public.plan_guests where id = ${body.chipId}`;
      // TODO(plg3n2): tell the organiser someone joined from the link under this name.
      return { token: tok, card: await buildCard(deps, tx, p, g!) };
    })),

  renameGuest: handler("renameGuest", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
      await tx`update public.plan_guests set first_name = ${body.firstName}, updated_at = now() where id = ${g.id}`;
      g.firstName = body.firstName;
      return buildCard(deps, tx, p, g);
    })),

  // plan/12 T11: a guest who is in says "We're here". The plan has happened; a guest has no account, so no visit row.
  hereGuestPlan: handler("hereGuestPlan", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode, true);
      const g = await loadGuest(tx, p, c.req.header("x-guest-token"));
      if (!g) throw badToken();
      if (!DECIDED.includes(p.status) && p.status !== "happened") throw conflict("conflict", "This plan isn't decided yet.");
      if (g.state !== "in" || !g.joinApproved) throw conflict("conflict", "Only people who are in can say they're here.");
      // Not before the night opens: a link holder must not end the plan days ahead (review plg3i-r1, finding 2).
      if (!(await nightHasOpened(tx, p.id))) throw conflict("conflict", "It's too early to say you're here. Try again closer to the time.");
      await markHappened(tx, { planId: p.id, userId: null, evidence: "self" });
      return buildCard(deps, tx, { ...p, status: "happened" }, g);
    })),

  // Listed places by name, the plan's area first. For a guest who is on the plan, to suggest one.
  findGuestSpots: handler("findGuestSpots", async ({ deps, auth, params, query, c }) => {
    const { p, g } = await deps.db.service(null, (tx) => reading(tx, params.linkCode, c.req.header("x-guest-token")));
    await allow(deps, GUEST.spotsPerGuest, `guest:${g.id}`, "That's a lot of searching. Wait a minute and try again.");
    const like = `%${query.q.replace(/[\\%_]/g, "\\$&")}%`;
    const young = await leaveOut18(deps, auth?.userId, c);
    const rows = await deps.db.service(null, (tx) => tx<{ placeId: string; name: string; category: string | null; locality: string | null }[]>`
      select pl.id as place_id, pl.name, pl.category, pl.locality
        from public.places pl, public.plans p
       where p.id = ${p.id} and pl.name ilike ${like}
         and pl.listing_status = 'live' and pl.status not in ('closed_permanently', 'closed_temporarily')
         and not private.place_rule_hidden(pl.id)
         and (p.city_id is null or pl.city_id = p.city_id) ${young ? tx`and coalesce(pl.age_limit, 0) < 18` : tx``}
       order by (pl.area_id is not distinct from p.area_id) desc, extensions.similarity(pl.name, ${query.q}) desc, pl.name, pl.id
       limit 8`);
    return {
      spots: rows.map((r) => ({
        placeId: r.placeId,
        name: r.name,
        meta: [words(r.category), r.locality].filter(Boolean).join(" · ") || null,
      })),
    };
  }),

  pitchGuestPlan: handler("pitchGuestPlan", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      // The member's order: the link, the token, then the plan. The plan and guest rows are locked.
      const p = await loadPlan(tx, params.linkCode, true);
      const g = await loadGuest(tx, p, c.req.header("x-guest-token"));
      if (!g) throw badToken();
      if (p.status === "happened") throw over();
      await tx`select 1 from public.plan_guests where id = ${g.id} for update`;
      await addGuestPitch(tx, p.id, g, body);
      return buildCard(deps, tx, { ...p, status: "voting" }, g);
    })),

  askGuestPlan: handler("askGuestPlan", async ({ deps, params, body, c }) => {
    const { g, setting } = await deps.db.service(null, async (tx) => {
      const { p, g } = await reading(tx, params.linkCode, c.req.header("x-guest-token"));
      if (!g.joinApproved) throw new ApiError(409, "join_needs_approval", "Ask the organiser to add you.");
      return { g, setting: await settingOf(tx, p) };
    });
    // Staff paused Tilly (console, Agents): said before any of today's questions is used up.
    if (await agentOff(deps, "finder", ASK_CITY)) return { kind: "nothing" as const, message: OFF.guestAsk, picks: [] };
    // The guest's own count first, so someone over it does not use up the plan's.
    await allow(deps, GUEST.askPerGuest, `guest:${g.id}`, "That's your questions for Tilly today. Ask again tomorrow.");
    await allow(deps, GUEST.askPerPlan, `plan:${setting.planId}`, "This plan has used today's questions for Tilly. Ask again tomorrow.");
    return askForPlan(deps, setting, body.question);
  }),
} satisfies Handlers;

/**
 * Every guest-link route, guarded against guessing link codes: an address past its limit (`linkMissLimit`) gets
 * 429 before the link is looked up, and each code no plan has counts as one miss for its address. The limit
 * holds for requests sent together too (lib/link-misses.ts).
 */
export function guardLinkMisses<N extends RouteName>(fn: Handler<N>): Handler<N> {
  return (ctx) => countingLinkMisses(ctx.deps.limiter, ctx.ip, async () => fn(ctx), "link_gone");
}

export const guestHandlers: Handlers = Object.fromEntries(
  Object.entries(linkHandlers).map(([name, fn]) => [name, guardLinkMisses(fn as Handler<keyof typeof linkHandlers>)]),
) as Handlers;

