/**
 * Guest plan-link routes (plg3g guest): a friend without the app opens a plan link, joins with an
 * optional first name, votes In / Maybe / Pass, says "I can't make it" and sets a name. A guest token
 * opens one plan. Rules and shapes: `packages/contracts/src/guest.ts`.
 *
 * Order of checks on every change: the link (404), then the token (401), then whether the plan is
 * still open (409). The plan row is locked first, so a change cannot slip in beside a lock.
 */
import { sha256, token } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError, bad, conflict, rateLimited } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { badToken, buildCard, closed, loadGuest, loadPlan, OPEN, takesAnswers, type GuestRow, type PlanRow } from "./card";

/** A first name when the guest taps "I'm in" without typing one. */
const DEFAULT_NAME = "Guest";

/**
 * Guest joins per plan per hour, counted under the plan row lock. Every guest reaches the API through
 * the page's own server, so an address limit would be one bucket for the whole site. A per-address
 * join limit returns once the API gets the browser's address it can trust (follow-up).
 */
const JOIN_PER_PLAN_HOUR = 20;

/**
 * A change: the link works, the token is a guest of this plan, and the plan still takes it. A vote
 * needs the plan open; an answer or a name also works on a decided RSVP plan (see `takesAnswers`).
 */
async function asGuest(tx: Tx, code: string, header: string | undefined, what: "vote" | "answer"): Promise<{ p: PlanRow; g: GuestRow }> {
  const p = await loadPlan(tx, code, true);
  const g = await loadGuest(tx, p, header);
  if (!g) throw badToken();
  if (what === "vote") {
    if (p.shape === "rsvp" || p.shape === "pick_time") throw conflict("conflict", "This plan has one place: just say you're in.");
    if (!OPEN.includes(p.status)) throw closed();
  } else if (!takesAnswers(p)) throw closed();
  return { p, g };
}

const tokenOf = ({ c }: { c: { req: { header(n: string): string | undefined } } }) => c.req.header("x-guest-token");

async function setState(tx: Tx, g: GuestRow, state: "in" | "out"): Promise<void> {
  await tx`update public.plan_guests set state = ${state}, answered_at = now(), updated_at = now() where id = ${g.id}`;
  g.state = state;
}

export const guestPlanHandlers: Handlers = {
  guestPlanGet: handler("guestPlanGet", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode);
      const g = await loadGuest(tx, p, c.req.header("x-guest-token"));
      return buildCard(tx, p, g);
    })),

  guestPlanJoin: handler("guestPlanJoin", async ({ deps, params, body }) => {
    return deps.db.service(null, async (tx) => {
      const p = await loadPlan(tx, params.linkCode, true);
      if (!takesAnswers(p)) throw closed();
      // No route lets an organiser approve a guest yet, so a held guest could never count: refuse first.
      if (p.settings.approval_needed === true) throw new ApiError(409, "join_needs_approval", "Ask the organiser to add you.");
      const [recent] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.plan_guests
         where plan_id = ${p.id} and joined_via = 'link' and created_at > now() - interval '1 hour'`;
      if (recent!.n >= JOIN_PER_PLAN_HOUR) throw rateLimited(600);
      const [c] = await tx<{ n: number }[]>`
        select (select count(*) from public.plan_members where plan_id = ${p.id})::int
             + (select count(*) from public.plan_guests where plan_id = ${p.id})::int as n`;
      if (c!.n >= p.maxMembers) throw new ApiError(409, "plan_full", `A plan has at most ${p.maxMembers} people.`);
      const tok = token("gst", 24);
      const [g] = await tx<GuestRow[]>`
        insert into public.plan_guests (plan_id, kind, first_name, token_hash, state, joined_via, join_approved, answered_at)
        values (${p.id}, 'light', ${body?.firstName ?? DEFAULT_NAME}, ${sha256(tok)}, 'in', 'link', true, now())
        returning id, first_name, state, join_approved, created_at`;
      return { token: tok, card: await buildCard(tx, p, g!) };
    });
  }),

  guestPlanVote: handler("guestPlanVote", (ctx) =>
    ctx.deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, ctx.params.linkCode, tokenOf(ctx), "vote");
      const { pitchId, value } = ctx.body;
      const [pitch] = await tx`select 1 from public.pitches where id = ${pitchId} and plan_id = ${p.id} and status = 'active'`;
      if (!pitch) throw bad("That option is not on this plan.");
      // An out guest comes back with In, and only In: Maybe or Pass would be a vote that does not count.
      if (g.state === "out" && value !== "in") throw conflict("conflict", "You said you can't make it. Tap I'm in to vote.");
      if (p.mode === "simple") {
        // One tap is the RSVP and the pick: In moves the pick; anything else clears it.
        await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id} and (kind = 'pick' or pitch_id = ${pitchId})`;
        if (value === "in") {
          await tx`insert into public.votes (pitch_id, plan_id, guest_id, value, kind, via, cast_at)
                   values (${pitchId}, ${p.id}, ${g.id}, 'in', 'pick', 'guest_page', now())`;
        }
      } else {
        await tx`insert into public.votes (pitch_id, plan_id, guest_id, value, kind, via, cast_at)
                 values (${pitchId}, ${p.id}, ${g.id}, ${value}, 'vote', 'guest_page', now())
                 on conflict (pitch_id, guest_id) where guest_id is not null
                 do update set value = excluded.value, kind = 'vote', cast_at = now(), updated_at = now()`;
      }
      if (value === "in" && g.state !== "in") await setState(tx, g, "in");
      return buildCard(tx, p, g);
    })),

  guestPlanAnswer: handler("guestPlanAnswer", (ctx) =>
    ctx.deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, ctx.params.linkCode, tokenOf(ctx), "answer");
      // "Out" clears the pick; the card and the engine leave an out guest's votes out of every count.
      if (ctx.body.state === "out") await tx`delete from public.votes where plan_id = ${p.id} and guest_id = ${g.id} and kind = 'pick'`;
      await setState(tx, g, ctx.body.state);
      return buildCard(tx, p, g);
    })),

  guestPlanName: handler("guestPlanName", (ctx) =>
    ctx.deps.db.service(null, async (tx) => {
      const { p, g } = await asGuest(tx, ctx.params.linkCode, tokenOf(ctx), "answer");
      await tx`update public.plan_guests set first_name = ${ctx.body.firstName}, updated_at = now() where id = ${g.id}`;
      g.firstName = ctx.body.firstName;
      return buildCard(tx, p, g);
    })),
};
