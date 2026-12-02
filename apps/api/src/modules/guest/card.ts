/**
 * The guest plan card and the rules around a guest token (plg3g guest). Everything here runs with
 * the service key, so each query is scoped to the one plan the link names, and a token must belong
 * to that plan. The rules are listed in `packages/contracts/src/guest.ts`.
 *
 * What a guest never gets: another plan, a phone number, a last name, a member's id, who voted what.
 * The card holds first names of people who are in, group totals and the guest's own answers.
 */
import type { ErrorCode, GuestPlanCard } from "@tonightly/contracts";
import { sha256 } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";

/** Link codes are 6 to 16 letters, digits, dash or underscore (plans.link_code's own check). */
const LINK_CODE = /^[A-Za-z0-9_-]{6,16}$/;
/** A guest token is `gst_` and 32 URL-safe characters (lib/crypto `token("gst", 24)`). */
const TOKEN = /^gst_[A-Za-z0-9_-]{20,64}$/;

// `link_gone` and `guest_token_invalid` are not in the shared ErrorCode list yet (common.ts is not
// this part's file); the page reads them as plain strings in the error body.
const guestCode = (c: "link_gone" | "guest_token_invalid") => c as unknown as ErrorCode;

export const gone = () => new ApiError(404, guestCode("link_gone"), "This link is not working any more.");
export const badToken = () => new ApiError(401, guestCode("guest_token_invalid"), "This browser is not on this plan.");
export const closed = () => new ApiError(409, "plan_closed", "This plan is decided. Answers are closed.");

type Value = "in" | "maybe" | "pass";
type GuestState = "invited" | "in" | "out";

export interface PlanRow {
  id: string;
  status: GuestPlanCard["status"];
  mode: GuestPlanCard["mode"];
  shape: GuestPlanCard["shape"];
  title: string | null;
  occasion: string | null;
  planDate: string | null;
  wStart: Date | null;
  wEnd: Date | null;
  deadline: Date | null;
  organiser: string | null;
  decidedPitchId: string | null;
  settings: { anyone_with_link?: boolean; approval_needed?: boolean };
  maxMembers: number;
  linkResetAt: Date | null;
}

export interface GuestRow {
  id: string;
  firstName: string;
  state: GuestState;
  joinApproved: boolean;
  createdAt: Date;
}

/** Open for answers: gathering and voting. Everything else is read-only. */
export const OPEN = ["gathering", "voting"];
/** Decided but still readable: the guest sees the winner. Anything else past open is gone. */
const DECIDED = ["locked", "booking", "booked"];
const READABLE = [...OPEN, ...DECIDED];

/**
 * Can this plan still take a guest's join, answer or name? Open plans can. An RSVP plan (shape D)
 * is locked from the moment it is shared and its whole job is the in or out, so it keeps taking
 * those while it is decided. Every other decided plan is read-only. Votes are open on OPEN only.
 */
export const takesAnswers = (p: Pick<PlanRow, "status" | "shape">): boolean =>
  OPEN.includes(p.status) || (p.shape === "rsvp" && DECIDED.includes(p.status));

/**
 * The plan a link names. Not a valid code, no such plan, a party, a draft, cancelled, expired or
 * over, or the link switched off: all the same 404. `forUpdate` locks the plan row, so a change
 * cannot slip in beside a lock.
 */
export async function loadPlan(tx: Tx, code: string, forUpdate = false): Promise<PlanRow> {
  if (!LINK_CODE.test(code)) throw gone();
  const [p] = await tx<PlanRow[]>`
    select p.id, p.status, p.mode, p.shape, p.title, p.occasion, p.plan_date::text as plan_date,
           case when p.agreed_window is not null then lower(p.agreed_window) else lower(p.proposed_window) end as w_start,
           case when p.agreed_window is not null then upper(p.agreed_window) else upper(p.proposed_window) end as w_end,
           p.deadline, u.first_name as organiser, p.decided_pitch_id, p.settings, p.max_members, p.link_reset_at
      from public.plans p left join public.users u on u.id = p.organiser_id
     where p.link_code = ${code} and p.kind = 'plan' ${forUpdate ? tx`for update of p` : tx``}`;
  if (!p || !READABLE.includes(p.status) || p.settings.anyone_with_link !== true) throw gone();
  return p;
}

/**
 * The guest the token names on this plan. No header: null (a reader with the link alone). A header
 * that is not a token, a token of another plan, a removed guest, or a token from before the link
 * was reset: 401. The plan id is part of the lookup, so a token of plan A finds nothing on plan B.
 */
export async function loadGuest(tx: Tx, p: PlanRow, header: string | undefined): Promise<GuestRow | null> {
  if (header === undefined) return null;
  if (!TOKEN.test(header)) throw badToken();
  const [g] = await tx<GuestRow[]>`
    select id, first_name, state, join_approved, created_at from public.plan_guests
     where plan_id = ${p.id} and token_hash = ${sha256(header)}`;
  if (!g) throw badToken();
  if (p.linkResetAt && g.createdAt < p.linkResetAt) throw badToken();
  return g;
}

const words = (s: string | null): string | null => (s ? s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : null);

/** The card for this guest (or for a reader with the link alone, when `g` is null). */
export async function buildCard(tx: Tx, p: PlanRow, g: GuestRow | null): Promise<GuestPlanCard> {
  const opts = await tx<{ pitchId: string; name: string | null; category: string | null; locality: string | null }[]>`
    select pi.id as pitch_id, coalesce(pl.name, ev.title) as name, coalesce(pl.category, ev.category) as category, pl.locality
      from public.pitches pi
      left join public.places pl on pl.id = pi.place_id
      left join public.events ev on ev.id = pi.event_id
     where pi.plan_id = ${p.id} and pi.status = 'active' order by pi.created_at, pi.id`;

  // Totals leave out anyone who is out and anyone the organiser has not approved yet.
  const tally = await tx<{ pitchId: string; value: Value; n: number }[]>`
    select v.pitch_id, v.value, count(*)::int as n from public.votes v
     where v.plan_id = ${p.id} and v.value in ('in', 'maybe', 'pass') and (
       (v.user_id is not null and exists (select 1 from public.plan_members m
          where m.plan_id = v.plan_id and m.user_id = v.user_id and m.join_approved and m.state <> 'out'))
       or (v.guest_id is not null and exists (select 1 from public.plan_guests x
          where x.plan_id = v.plan_id and x.id = v.guest_id and x.join_approved and x.state <> 'out')))
     group by v.pitch_id, v.value`;

  // An out guest's own answers are not shown back as theirs: "out" cleared the pick and the votes
  // stopped counting, so the card does not offer them as live.
  const mineRows =
    g && g.state !== "out"
      ? await tx<{ pitchId: string; value: Value; kind: string }[]>`
          select pitch_id, value, kind from public.votes where plan_id = ${p.id} and guest_id = ${g.id}`
      : [];

  const [n] = await tx<{ n: number }[]>`
    select (select count(*) from public.plan_members m where m.plan_id = ${p.id} and m.join_approved and m.state = 'in')::int
         + (select count(*) from public.plan_guests x where x.plan_id = ${p.id} and x.join_approved and x.state = 'in')::int as n`;

  let names: string[] | null = null;
  let plus = 0;
  if (g && g.state === "in" && g.joinApproved) {
    const rows = await tx<{ n: string }[]>`
      select u.first_name as n from public.plan_members m join public.users u on u.id = m.user_id
       where m.plan_id = ${p.id} and m.join_approved and m.state = 'in' and u.first_name is not null
      union all
      select x.first_name from public.plan_guests x
       where x.plan_id = ${p.id} and x.join_approved and x.state = 'in' and (x.kind = 'light' or x.they_know)`;
    names = rows.map((r) => r.n).sort();
    const [h] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.plan_guests x
       where x.plan_id = ${p.id} and x.join_approved and x.state = 'in' and x.kind = 'named' and not x.they_know`;
    plus = h!.n;
  }

  const decided = DECIDED.includes(p.status);
  // Totals only after this guest's own answer (or once decided), so the list is not read top-down.
  const showCounts = mineRows.length > 0 || decided;
  const options = opts.map((o) => {
    const mine = mineRows.find((m) => m.pitchId === o.pitchId);
    const c = (v: Value) => tally.find((t) => t.pitchId === o.pitchId && t.value === v)?.n ?? 0;
    return {
      pitchId: o.pitchId,
      name: o.name ?? "This place",
      meta: words(o.category),
      photoUrl: null,
      counts: showCounts ? { in: c("in"), maybe: c("maybe"), pass: c("pass") } : null,
      mine: mine?.value ?? null,
      picked: mine?.kind === "pick",
    };
  });

  const won = decided && p.decidedPitchId ? options.find((o) => o.pitchId === p.decidedPitchId) : undefined;
  let why: string | null = null;
  if (won) {
    const [r] = await tx<{ line: string | null }[]>`
      select why ->> 'line' as line from public.plan_results where plan_id = ${p.id} order by created_at desc limit 1`;
    why = r?.line ?? null;
  }

  return {
    planId: p.id,
    status: p.status,
    mode: p.mode,
    shape: p.shape,
    title: words(p.occasion) ?? p.title,
    area: opts.find((o) => o.locality)?.locality ?? null,
    date: p.planDate,
    window: p.wStart && p.wEnd ? { start: p.wStart.toISOString(), end: p.wEnd.toISOString() } : null,
    cutoff: p.deadline ? p.deadline.toISOString() : null,
    organiser: p.organiser,
    inCount: n!.n,
    options,
    winner: won ? { pitchId: won.pitchId, name: won.name, meta: won.meta, photoUrl: null, why } : null,
    you: g ? { firstName: g.firstName, state: g.state } : null,
    names,
    plusGuests: plus,
  };
}
