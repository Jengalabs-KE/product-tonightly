/**
 * Guest-token routes (guest plan page v2). A guest has no account: a browser token (only its SHA-256
 * is stored in `plan_guests`) names one plan. Everything here runs with the service key, so each
 * query is scoped to the plan the link names, and the token must belong to that plan. Rules: the
 * comment in `packages/contracts/src/guests.ts`.
 */
import type { GuestCard } from "@tonightly/contracts";
import { sha256, token } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { isLoop, isOpen } from "../plans/engine";

const gone = () => new ApiError(404, "link_gone", "This link is not working any more.");
const badToken = () => new ApiError(401, "guest_token_invalid", "This browser is not on this plan.");
const votesClosed = () => new ApiError(409, "plan_closed", "This plan is decided. Votes are closed.");
const over = () => new ApiError(409, "plan_closed", "This plan is over. Answers are closed.");
const noLateJoin = () => new ApiError(409, "plan_closed", "This plan is already decided. Ask the organiser.");

interface PlanRow {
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
  settings: { anyone_with_link?: boolean; approval_needed?: boolean; loop?: string };
  maxMembers: number;
}
interface GuestRow { id: string; firstName: string; state: "invited" | "in" | "out"; joinApproved: boolean }

const DECIDED = ["locked", "booking", "booked"];

async function loadPlan(tx: Tx, code: string): Promise<PlanRow> {
  const [p] = await tx<PlanRow[]>`
    select p.id, p.status, p.mode, p.shape, p.title, p.occasion, p.plan_date::text as plan_date,
           coalesce(p.agreed_window, p.proposed_window)::text as "window", p.deadline,
           u.first_name as organiser, p.decided_pitch_id, p.settings, p.max_members
      from public.plans p left join public.users u on u.id = p.organiser_id
     where p.link_code = ${code}`;
  if (!p || p.status === ("draft" as string) || p.status === "cancelled" || p.status === "expired") throw gone();
  return p;
}

/** The guest the token names on this plan, or null with no token. A wrong token is 401. */
async function loadGuest(tx: Tx, planId: string, tok: string | null): Promise<GuestRow | null> {
  if (!tok) return null;
  const [g] = await tx<GuestRow[]>`
    select id, first_name, state, join_approved from public.plan_guests
     where plan_id = ${planId} and token_hash = ${sha256(tok)}`;
  if (!g) throw badToken();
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

/** The card for this guest. Out guests (members or guests) are left out of every count. */
export async function buildCard(tx: Tx, p: PlanRow, g: GuestRow | null): Promise<GuestCard> {
  const opts = await tx<{ pitchId: string; name: string; category: string | null; locality: string | null }[]>`
    select pi.id as pitch_id, coalesce(pl.name, ev.title) as name, pl.category, pl.locality
      from public.pitches pi
      left join public.places pl on pl.id = pi.place_id
      left join public.events ev on ev.id = pi.event_id
     where pi.plan_id = ${p.id} order by pi.created_at, pi.id`;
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

  // Totals only after this guest's own vote, so the list is not read top-down. An out guest's own
  // pick is not counted and not shown as picked.
  const hasVoted = mineRows.length > 0;
  const cardOpts = opts.map((o) => {
    const mine = mineRows.find((m) => m.pitchId === o.pitchId);
    const c = (v: string) => tally.find((t) => t.pitchId === o.pitchId && t.value === v)?.n ?? 0;
    return {
      pitchId: o.pitchId,
      name: o.name,
      meta: words(o.category),
      photoUrl: null,
      counts: hasVoted ? { in: c("in"), maybe: c("maybe"), pass: c("pass") } : null,
      mine: mine?.value ?? null,
      picked: mine?.kind === "pick" && g?.state !== "out",
    };
  });
  const decided = ["locked", "booking", "booked", "happened"].includes(p.status);
  const win = decided && p.decidedPitchId ? cardOpts.find((o) => o.pitchId === p.decidedPitchId) : undefined;

  return {
    planId: p.id,
    status: p.status,
    mode: p.mode,
    shape: p.shape,
    title: words(p.occasion) ?? p.title,
    area: opts.find((o) => o.locality)?.locality ?? null,
    date: p.planDate,
    window: windowOf(p.window),
    cutoff: p.deadline ? p.deadline.toISOString() : null,
    organiser: p.organiser,
    inCount: n!.n,
    options: cardOpts,
    winner: win ? { pitchId: win.pitchId, name: win.name, meta: win.meta, photoUrl: null, why: null } : null,
    you: g ? { firstName: g.firstName, state: g.state } : null,
    names,
    plusGuests: plus,
  };
}

/** The token header: absent is fine on a read; on a change it must be there. */
const headerToken = (h: string | undefined): string | null => (h && h.length >= 16 && h.length <= 200 ? h : null);

/**
 * A change by a guest: the token is a guest of this plan and the plan has not happened. As for a
 * member (setMyState), in, out and a name stay open after the lock. Locks the guest row.
 */
async function asGuest(tx: Tx, code: string, tok: string | null): Promise<{ p: PlanRow; g: GuestRow }> {
  const p = await loadPlan(tx, code);
  const g = await loadGuest(tx, p.id, tok);
  if (!g) throw badToken();
  if (p.status === "happened") throw over();
  await tx`select 1 from public.plan_guests where id = ${g.id} for update`;
  return { p, g };
}

export const guestHandlers: Handlers = {
  getGuestPlan: handler("getGuestPlan", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode);
      const g = await loadGuest(tx, p.id, headerToken(c.req.header("x-guest-token")));
      if (!g && p.settings.anyone_with_link !== true) throw gone();
      return buildCard(tx, p, g);
    })),

  joinGuestPlan: handler("joinGuestPlan", ({ deps, params, body }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode);
      if (p.settings.anyone_with_link !== true) throw gone();
      // The member rule (joinPlan): a group-loop plan also takes a late joiner once decided.
      if (!isOpen(p.status) && !(isLoop(p) && DECIDED.includes(p.status))) throw p.status === "happened" ? over() : noLateJoin();
      await tx`select 1 from public.plans where id = ${p.id} for update`;
      const [c] = await tx<{ n: number }[]>`
        select (select count(*) from public.plan_members where plan_id = ${p.id})::int
             + (select count(*) from public.plan_guests where plan_id = ${p.id})::int as n`;
      if (c!.n >= p.maxMembers) throw new ApiError(409, "plan_full", `A plan has at most ${p.maxMembers} people.`);
      const tok = token("gst", 24);
      const approved = p.settings.approval_needed !== true;
      const [g] = await tx<GuestRow[]>`
        insert into public.plan_guests (plan_id, kind, first_name, token_hash, state, joined_via, join_approved, answered_at)
        values (${p.id}, 'light', ${body?.firstName ?? "Guest"}, ${sha256(tok)}, 'in', 'link', ${approved}, now())
        returning id, first_name, state, join_approved`;
      return { token: tok, card: await buildCard(tx, p, g!) };
    })),

  voteGuestPlan: handler("voteGuestPlan", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, headerToken(c.req.header("x-guest-token")));
      // The vote closes at the lock; an RSVP plan never has one.
      if (!isOpen(p.status) || p.shape === "rsvp") throw votesClosed();
      const [pitch] = await tx`select 1 from public.pitches where id = ${body.pitchId} and plan_id = ${p.id}`;
      if (!pitch) throw bad("That option is not on this plan.");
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
        await tx`update public.plan_guests set state = 'in', answered_at = now(), updated_at = now() where id = ${g.id}`;
        g.state = "in";
      }
      return buildCard(tx, p, g);
    })),

  answerGuestPlan: handler("answerGuestPlan", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, headerToken(c.req.header("x-guest-token")));
      // While the vote is open, "out" clears the pick. After the lock the vote rows stay, as for a
      // member's "Can't make it". Either way an out guest's votes are not counted (see buildCard).
      if (body.state === "out" && isOpen(p.status)) await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id} and kind = 'pick'`;
      await tx`update public.plan_guests set state = ${body.state}, answered_at = now(), updated_at = now() where id = ${g.id}`;
      g.state = body.state;
      return buildCard(tx, p, g);
    })),

  renameGuest: handler("renameGuest", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, params.linkCode, headerToken(c.req.header("x-guest-token")));
      await tx`update public.plan_guests set first_name = ${body.firstName}, updated_at = now() where id = ${g.id}`;
      g.firstName = body.firstName;
      return buildCard(tx, p, g);
    })),
};
