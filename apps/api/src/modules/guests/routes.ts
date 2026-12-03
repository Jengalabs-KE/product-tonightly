/**
 * Guest-token routes (guest plan page v2). A guest has no account: a browser token (only its SHA-256
 * is stored in `plan_guests`) names one plan. Everything here runs with the service key, so each
 * query is scoped to the plan the link names, and the token must belong to that plan. Rules: the
 * comment in `packages/contracts/src/guests.ts`.
<<<<<<< HEAD
=======
 *
 * Order of checks on every change: the link (404), then the token (401), then whether the plan
 * still takes it (409). The plan row is locked first, so a change cannot slip in beside a lock.
>>>>>>> origin/main
 */
import type { GuestCard } from "@tonightly/contracts";
import { sha256, token } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
<<<<<<< HEAD
import { ApiError, bad } from "../../lib/errors";
=======
import { ApiError, bad, conflict, rateLimited } from "../../lib/errors";
>>>>>>> origin/main
import { handler, type Handlers } from "../../lib/http";

const gone = () => new ApiError(404, "link_gone", "This link is not working any more.");
const badToken = () => new ApiError(401, "guest_token_invalid", "This browser is not on this plan.");
<<<<<<< HEAD
const closed = () => new ApiError(409, "plan_closed", "This plan no longer takes that answer.");
=======
const closed = () => new ApiError(409, "plan_closed", "This plan is decided. Answers are closed.");

/** A guest token is `gst_` and URL-safe characters (lib/crypto `token("gst", 24)`). */
const TOKEN = /^gst_[A-Za-z0-9_-]{20,64}$/;

/**
 * Guest joins per plan per hour, counted under the plan row lock. Every guest reaches the API through
 * the page's own server, so an address limit would be one bucket for the whole site.
 */
const JOIN_PER_PLAN_HOUR = 20;
>>>>>>> origin/main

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
<<<<<<< HEAD
  settings: { anyone_with_link?: boolean; approval_needed?: boolean };
  maxMembers: number;
}
interface GuestRow { id: string; firstName: string; state: "invited" | "in" | "out"; joinApproved: boolean }

/** Votes are taken while the plan is open. */
const OPEN = ["gathering", "voting"];
/**
 * In or out (and a guest's name) are taken until the night has happened: a decided plan still needs
 * to know who is coming, and an RSVP plan is locked from the start. Same as a member's own answer.
 */
const TAKES_PEOPLE = [...OPEN, "locked", "booking", "booked"];

async function loadPlan(tx: Tx, code: string): Promise<PlanRow> {
  const [p] = await tx<PlanRow[]>`
    select p.id, p.status, p.mode, p.shape, p.title, p.occasion, p.plan_date::text as plan_date,
           coalesce(p.agreed_window, p.proposed_window)::text as "window", p.deadline,
           u.first_name as organiser, p.decided_pitch_id, p.settings, p.max_members
      from public.plans p left join public.users u on u.id = p.organiser_id
     where p.link_code = ${code} and p.kind = 'plan'`;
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
=======
  settings: { anyone_with_link?: boolean; approval_needed?: boolean; loop?: string };
  maxMembers: number;
  linkResetAt: Date | null;
}
interface GuestRow { id: string; firstName: string; state: "invited" | "in" | "out"; joinApproved: boolean; createdAt: Date }

const OPEN = ["gathering", "voting"];
const DECIDED = ["locked", "booking", "booked"];

/**
 * Can this plan still take a guest's join, answer or name? Open plans can. An RSVP plan is locked
 * from the moment it is shared and its whole job is the in or out, so it keeps taking those while
 * it is decided. Every other decided plan is read-only. Votes are open on OPEN only.
 */
const takesAnswers = (p: Pick<PlanRow, "status" | "shape">): boolean =>
  OPEN.includes(p.status) || (p.shape === "rsvp" && DECIDED.includes(p.status));

/**
 * The plan a link names. No such plan, a party, a plan not on the group loop, a draft, cancelled
 * or expired, or the link switched off: all the same 404, for token holders too. `forUpdate`
 * locks the plan row, so a change cannot slip in beside a lock.
 */
async function loadPlan(tx: Tx, code: string, forUpdate = false): Promise<PlanRow> {
  const [p] = await tx<PlanRow[]>`
    select p.id, p.status, p.mode, p.shape, p.title, p.occasion, p.plan_date::text as plan_date,
           coalesce(p.agreed_window, p.proposed_window)::text as "window", p.deadline,
           u.first_name as organiser, p.decided_pitch_id, p.settings, p.max_members, p.link_reset_at
      from public.plans p left join public.users u on u.id = p.organiser_id
     where p.link_code = ${code} and p.kind = 'plan' ${forUpdate ? tx`for update of p` : tx``}`;
  if (!p || p.status === ("draft" as string) || p.status === "cancelled" || p.status === "expired") throw gone();
  if (p.settings.loop !== "v2" || p.settings.anyone_with_link !== true) throw gone();
  return p;
}

/**
 * The guest the token names on this plan, or null with no header (a reader with the link alone).
 * A header that is not a token, a token of another plan, a removed guest, or a token from before
 * the link was reset: 401, on reads too.
 */
async function loadGuest(tx: Tx, p: PlanRow, header: string | undefined): Promise<GuestRow | null> {
  if (header === undefined) return null;
  if (!TOKEN.test(header)) throw badToken();
  const [g] = await tx<GuestRow[]>`
    select id, first_name, state, join_approved, created_at from public.plan_guests
     where plan_id = ${p.id} and token_hash = ${sha256(header)}`;
  if (!g) throw badToken();
  if (p.linkResetAt && g.createdAt < p.linkResetAt) throw badToken();
>>>>>>> origin/main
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
<<<<<<< HEAD
  // pick is not counted (answer out clears it), so `picked` follows the live row.
  const hasVoted = mineRows.length > 0;
  const cardOpts = opts.map((o) => {
    const mine = mineRows.find((m) => m.pitchId === o.pitchId);
=======
  // pick is not counted (answer out clears it), so `picked` follows the live row. Their own votes
  // are not shown back as theirs while they are out: they stopped counting.
  const hasVoted = mineRows.length > 0;
  const out = g?.state === "out";
  const cardOpts = opts.map((o) => {
    const mine = out ? undefined : mineRows.find((m) => m.pitchId === o.pitchId);
>>>>>>> origin/main
    const c = (v: string) => tally.find((t) => t.pitchId === o.pitchId && t.value === v)?.n ?? 0;
    return {
      pitchId: o.pitchId,
      name: o.name,
      meta: words(o.category),
      photoUrl: null,
      counts: hasVoted ? { in: c("in"), maybe: c("maybe"), pass: c("pass") } : null,
      mine: mine?.value ?? null,
<<<<<<< HEAD
      picked: mine?.kind === "pick" && g?.state !== "out",
=======
      picked: mine?.kind === "pick",
>>>>>>> origin/main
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

<<<<<<< HEAD
/** The token header: absent is fine on a read; on a change it must be there. */
const headerToken = (h: string | undefined): string | null => (h && h.length >= 16 && h.length <= 200 ? h : null);

/** A change: the plan still takes it (`when`) and the token is a guest of this plan. Locks the guest row. */
async function asGuest(tx: Tx, code: string, tok: string | null, when: readonly string[]): Promise<{ p: PlanRow; g: GuestRow }> {
  const p = await loadPlan(tx, code);
  const g = await loadGuest(tx, p.id, tok);
  if (!g) throw badToken();
  if (!when.includes(p.status)) throw closed();
=======
/**
 * A change: the link works, the token is a guest of this plan, and the plan still takes it. A vote
 * needs the plan open; an answer or a name also works on a decided RSVP plan (see `takesAnswers`).
 * Locks the plan row, then the guest row.
 */
async function asGuest(tx: Tx, code: string, header: string | undefined, what: "vote" | "answer"): Promise<{ p: PlanRow; g: GuestRow }> {
  const p = await loadPlan(tx, code, true);
  const g = await loadGuest(tx, p, header);
  if (!g) throw badToken();
  if (what === "vote") {
    if (p.shape === "rsvp" || p.shape === "pick_time") throw conflict("conflict", "This plan has one place: just say you're in.");
    if (!OPEN.includes(p.status)) throw closed();
  } else if (!takesAnswers(p)) throw closed();
>>>>>>> origin/main
  await tx`select 1 from public.plan_guests where id = ${g.id} for update`;
  return { p, g };
}

export const guestHandlers: Handlers = {
  getGuestPlan: handler("getGuestPlan", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode);
<<<<<<< HEAD
      const g = await loadGuest(tx, p.id, headerToken(c.req.header("x-guest-token")));
      if (!g && p.settings.anyone_with_link !== true) throw gone();
=======
      const g = await loadGuest(tx, p, c.req.header("x-guest-token"));
>>>>>>> origin/main
      return buildCard(tx, p, g);
    })),

  joinGuestPlan: handler("joinGuestPlan", ({ deps, params, body }) =>
    deps.db.service(null, async (tx) => {
<<<<<<< HEAD
      const p = await loadPlan(tx, params.linkCode);
      if (p.settings.anyone_with_link !== true) throw gone();
      if (!TAKES_PEOPLE.includes(p.status)) throw closed();
      await tx`select 1 from public.plans where id = ${p.id} for update`;
=======
      const p = await loadPlan(tx, params.linkCode, true);
      if (!takesAnswers(p)) throw closed();
      // No route lets an organiser approve a guest yet, so a held guest could never count: refuse first.
      if (p.settings.approval_needed === true) throw new ApiError(409, "join_needs_approval", "Ask the organiser to add you.");
      const [recent] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.plan_guests
         where plan_id = ${p.id} and joined_via = 'link' and created_at > now() - interval '1 hour'`;
      if (recent!.n >= JOIN_PER_PLAN_HOUR) throw rateLimited(600);
>>>>>>> origin/main
      const [c] = await tx<{ n: number }[]>`
        select (select count(*) from public.plan_members where plan_id = ${p.id})::int
             + (select count(*) from public.plan_guests where plan_id = ${p.id})::int as n`;
      if (c!.n >= p.maxMembers) throw new ApiError(409, "plan_full", `A plan has at most ${p.maxMembers} people.`);
      const tok = token("gst", 24);
<<<<<<< HEAD
      const approved = p.settings.approval_needed !== true;
      const [g] = await tx<GuestRow[]>`
        insert into public.plan_guests (plan_id, kind, first_name, token_hash, state, joined_via, join_approved, answered_at)
        values (${p.id}, 'light', ${body?.firstName ?? "Guest"}, ${sha256(tok)}, 'in', 'link', ${approved}, now())
        returning id, first_name, state, join_approved`;
=======
      const [g] = await tx<GuestRow[]>`
        insert into public.plan_guests (plan_id, kind, first_name, token_hash, state, joined_via, join_approved, answered_at)
        values (${p.id}, 'light', ${body?.firstName ?? "Guest"}, ${sha256(tok)}, 'in', 'link', true, now())
        returning id, first_name, state, join_approved, created_at`;
>>>>>>> origin/main
      return { token: tok, card: await buildCard(tx, p, g!) };
    })),

  voteGuestPlan: handler("voteGuestPlan", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
<<<<<<< HEAD
      const { p, g } = await asGuest(tx, params.linkCode, headerToken(c.req.header("x-guest-token")), OPEN);
      const [pitch] =await tx`select 1 from public.pitches where id = ${body.pitchId} and plan_id = ${p.id} and status = 'active'`;
      if (!pitch) throw bad("That option is not on this plan.");
      if (p.mode === "simple") {
        // One tap is the RSVP and the pick: only In moves the pick. Maybe or Pass clears just this option.
        if (body.value === "in") {
          await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id}
                      and (kind = 'pick' or pitch_id = ${body.pitchId})`;
        } else {
          await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id} and pitch_id = ${body.pitchId}`;
        }
=======
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "vote");
      const [pitch] = await tx`select 1 from public.pitches where id = ${body.pitchId} and plan_id = ${p.id} and status = 'active'`;
      if (!pitch) throw bad("That option is not on this plan.");
      // An out guest comes back with In, and only In: Maybe or Pass would be a vote that does not count.
      if (g.state === "out" && body.value !== "in") throw conflict("conflict", "You said you can't make it. Tap I'm in to vote.");
      if (p.mode === "simple") {
        // One tap is the RSVP and the pick: In moves the pick; anything else clears it.
        await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id}
                    and (kind = 'pick' or pitch_id = ${body.pitchId})`;
>>>>>>> origin/main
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
<<<<<<< HEAD
      const { p, g } = await asGuest(tx, params.linkCode, headerToken(c.req.header("x-guest-token")), TAKES_PEOPLE);
      // "Out" clears the pick, and the counts leave out an out guest's votes (see buildCard). Once
      // the plan is decided the votes are its record and stay as they are.
      if (body.state === "out" && OPEN.includes(p.status)) await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id} and kind = 'pick'`;
=======
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
      // "Out" clears the pick, and the counts leave out an out guest's votes (see buildCard).
      if (body.state === "out") await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id} and kind = 'pick'`;
>>>>>>> origin/main
      await tx`update public.plan_guests set state = ${body.state}, answered_at = now(), updated_at = now() where id = ${g.id}`;
      g.state = body.state;
      return buildCard(tx, p, g);
    })),

  renameGuest: handler("renameGuest", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
<<<<<<< HEAD
      const { p, g } = await asGuest(tx, params.linkCode, headerToken(c.req.header("x-guest-token")), TAKES_PEOPLE);
=======
      const { p, g } = await asGuest(tx, params.linkCode, c.req.header("x-guest-token"), "answer");
>>>>>>> origin/main
      await tx`update public.plan_guests set first_name = ${body.firstName}, updated_at = now() where id = ${g.id}`;
      g.firstName = body.firstName;
      return buildCard(tx, p, g);
    })),
};
