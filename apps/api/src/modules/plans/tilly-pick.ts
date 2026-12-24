/**
 * "Let Tilly pick" (G3, plg3d): the organiser taps it, sees one place, and one more tap shares it
 * as a locked RSVP plan (shape D) with lock reason `concierge_pick` and the line "Plansy's pick,
 * confirmed by <first name>."
 *
 * Nothing is stored until that second tap (G3-PARTS D9, from U15):
 * - `POST /tilly/plan-pick` works out one place and returns it with a token the API signed. The
 *   work is done inside a transaction that is rolled back, so the people's limits are checked by the
 *   same code that checks a real plan, and no draft plan is left behind.
 * - `POST /tilly/plan-pick/confirm` takes the token back. It makes the plan, adds the place as
 *   Tilly's pitch and locks it, in one transaction (`createLoopPlan`, the same path every plan
 *   takes, with the place checked against everyone's limits again).
 *
 * The token is the only proof that Tilly picked the place. It holds the organiser's request (so
 * the tap cannot change it), the place, an expiry (15 minutes) and the id the plan must have. Using
 * that id for the plan row makes a token work once: a second tap finds the row and gets a fresh
 * pick, as does an expired token. The client's word that Tilly picked something is never read.
 *
 * Private limits stay on the server: the proposal and its words name no member and no limit.
 */
import { randomUUID } from "node:crypto";
import { CONCIERGE, checkPlace, inMemberIds, scoreAll, type Pitch as EnginePitch } from "@tonightly/huddle-engine";
import { TillyPickBody, TillyPickProposal, Uuid, type CreatePlanBody } from "@tonightly/contracts";
import { z } from "zod";
import type { Deps } from "../../deps";
import { agentOff, OFF } from "../../lib/agent-pause";
import { hmac, safeEqual } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError, bad, forbidden } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { advisePlanPlaces, hiddenAreas, placeHiddenAt } from "../advisory/apply";
import { choosePicks, type RankedCandidate } from "../ask/agents";
import { askRuntime } from "../ask/runtime";
import { searchOpenFirst } from "../ask/suggest";
import { FIRST_CATEGORIES, planAsksNightlife } from "../../../../../packages/ranking/src/index";
import { tillyCandidates } from "../places/picks";
import { flagsOf, loadPlanState } from "./engine";
import { readPlanView } from "./read";

/** How long a proposal can be confirmed. */
export const PICK_TOKEN_MINUTES = 15;

type PickRequest = z.infer<typeof TillyPickBody>;
type CreateBody = z.infer<typeof CreatePlanBody>;

/** What `createLoopPlan` is given to lock the plan as Tilly's pick. */
export interface ConciergeClaim {
  /** The id the plan row gets: the token's own, so a token makes one plan at most. */
  planId: string;
  placeId: string;
  /** The line Tilly gave for the place (a template, never a member's need). */
  reason: string;
}

/** `createLoopPlan` in plans/routes.ts, handed in so this file does not import that one. */
export type CreateLoopPlan = (tx: Tx, userId: string, body: CreateBody, concierge?: ConciergeClaim) => Promise<string>;

// The token -------------------------------------------------------------------------------------

const PickClaims = z.object({
  v: z.literal(1),
  /** The organiser: only they can confirm. */
  u: Uuid,
  /** The place. */
  p: Uuid,
  /** The id the plan will have. */
  id: Uuid,
  /** Expiry, ms since the epoch. */
  exp: z.number().int(),
  /** Tilly's line for the place. */
  r: z.string().max(200),
  /** The organiser's request, as the proposal was made. */
  b: TillyPickBody,
});
export type PickClaims = z.infer<typeof PickClaims>;

const keyFor = (secret: string) => `${secret}:tilly-plan-pick:v1`;

/** `<claims, base64url>.<signature>`. The secret is the project's, kept apart by the key's label. */
export function signPick(secret: string, claims: PickClaims): string {
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${body}.${hmac(keyFor(secret), body)}`;
}

/** The claims if the token is ours and unaltered; null for anything else. Expiry is not checked here. */
export function readPick(secret: string, token: string): PickClaims | null {
  const [body, sig, ...rest] = token.split(".");
  if (!body || !sig || rest.length > 0) return null;
  if (!safeEqual(sig, hmac(keyFor(secret), body))) return null;
  try {
    const parsed = PickClaims.safeParse(JSON.parse(Buffer.from(body, "base64url").toString("utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// The proposal ----------------------------------------------------------------------------------

type Proposal = z.infer<typeof TillyPickProposal>;
type Nothing = { kind: "nothing"; message: string };

const NOTHING = "Nothing fits everyone right now. Try another time or area, or pick a place yourself.";

/** Thrown to end the dry run: the transaction is rolled back and the value comes out with it. */
class DryRun<T> extends Error {
  constructor(readonly value: T) {
    super("dry run");
  }
}

/** The plan's city: the request's, else the organiser's, else Nairobi. */
async function citySlugFor(deps: Deps, userId: string, cityId: string | undefined): Promise<string> {
  return deps.db.service(userId, async (tx) => {
    const [me] = await tx<{ cityId: string | null }[]>`select city_id from public.users where id = ${userId}`;
    const id = cityId ?? me?.cityId ?? null;
    const [c] = id
      ? await tx<{ slug: string }[]>`select slug from public.cities where id = ${id}`
      : await tx<{ slug: string }[]>`select slug from public.cities where slug = 'nairobi'`;
    return c?.slug ?? "nairobi";
  });
}

/**
 * One place that breaks no one's limit, or nothing. The candidates come from B25's search for the
 * city and area. They are then scored against the whole group inside a plan made only to be
 * rolled back, so the engine sees every member's private limits and `eligible` means what it means
 * for a real plan. Tilly never offers a place that fails a limit, and never a paid one (G6).
 *
 * Why not `suggestPorts(...).rankCandidates(planId)`: it reads an existing plan row, and there is
 * none until the tap. This mirrors its steps over the dry-run plan instead.
 */
export async function proposeTillyPick(deps: Deps, userId: string, req: PickRequest, createPlan: CreateLoopPlan): Promise<Proposal | Nothing> {
  if (req.settings?.tillyPicks === false) throw bad("Tilly picks are switched off for this plan.");
  const city = await citySlugFor(deps, userId, req.cityId);
  // Staff paused Tilly's picks (console, Agents).
  if (await agentOff(deps, "suggest", city)) return { kind: "nothing", message: OFF.picks };
  const rt = await askRuntime(deps);

  // Searched with and without `openAt` (the window's start): known-open places however far down
  // they rank, and places with unknown hours. The engine checks the whole window below, failing
  // closed places and flagging unknown ones.
  const outing = new Date(req.proposedWindow.start);
  // ps30: the chosen area hidden on the plan's day: say why and offer other areas.
  const hidden = req.areaId ? await hiddenAreas(deps, "tilly_pick", [req.areaId], outing) : undefined;
  if (hidden) return { kind: "nothing", message: hidden.sentence };
  // Bars and clubs only when the plan is for drinks or a night out.
  const nightlife = planAsksNightlife(req.occasion);
  const searched = await searchOpenFirst(
    rt.catalog,
    userId,
    { city, kinds: ["place"], filters: { areaIds: req.areaId ? [req.areaId] : undefined, ...(nightlife ? {} : { categories: [...FIRST_CATEGORIES] }) }, limit: 30 },
    new Date(req.proposedWindow.start),
  );
  // ps30: other hidden areas' places go; a warned place's message goes with Tilly's words.
  const { rows: found, warn } = await advisePlanPlaces(deps, "tilly_pick", searched, outing);
  const ids = found.map((r) => r.id);
  if (!ids.length) return { kind: "nothing", message: NOTHING };

  let picked: { id: string; name: string; reason: string; area?: string; category?: string; priceFromKes?: number; score: number } | null = null;
  try {
    await deps.db.service(userId, async (tx) => {
      // The plan the organiser is about to make, with the same people. A request that could not
      // become a plan (a window already over, someone they cannot invite) fails here, with the
      // same words it would fail with at the tap.
      const planId = await createPlan(tx, userId, { ...req, preset: "simple" });
      // Listed and open (or opening), and in the area the organiser chose. The area is held here
      // too, not only in the search: a place outside it is never offered, whatever the search did.
      const live = new Set(
        (await tx<{ id: string }[]>`
          select id from public.places where id = any(${ids}::uuid[])
             and listing_status = 'live' and status not in ('closed_permanently', 'closed_temporarily')
             and (${req.areaId ?? null}::uuid is null or area_id = ${req.areaId ?? null}::uuid)`).map((r) => r.id),
      );
      const state = await loadPlanState(tx, planId, { withProfiles: true, placesFor: ids.filter((id) => live.has(id)) });
      const placeById = new Map((state.places ?? []).map((p) => [p.id, p]));
      const pitches: EnginePitch[] = ids
        .filter((id) => placeById.has(id))
        .map((id, i) => ({ id: `tilly-${i}`, placeId: id, by: CONCIERGE, source: "concierge", at: state.now }));
      const scored = scoreAll({ plan: state.plan, members: state.profiles ?? [], limitOnly: state.guestLimits, places: state.places ?? [], pitches, votes: [], credits: state.credits, now: state.now });
      // The one engine orders what the group check let through and gives the reason (plan/19 3b.2).
      const now = new Date();
      const win = { start: new Date(req.proposedWindow.start), end: new Date(req.proposedWindow.end) };
      const [area] = req.areaId ? await tx<{ name: string }[]>`select name from public.areas where id = ${req.areaId}` : [];
      const candidates: RankedCandidate[] = tillyCandidates(
        found,
        scored.scores,
        { at: now, nightlife, ...(win.end > now ? { window: { start: win.start > now ? win.start : now, end: win.end } } : {}), ...(area ? { areas: [area.name] } : {}) },
        flagsOf,
      );
      const [pick] = choosePicks(candidates, new Set(), Math.max(1, (state.profiles ?? []).length), 1);
      const chosen = pick ? candidates.find((c) => c.id === pick.id) : undefined;
      throw new DryRun(pick && chosen
        ? { id: pick.id, name: chosen.name, reason: pick.reason, area: chosen.area, category: chosen.category, priceFromKes: chosen.priceFromKes, score: chosen.score }
        : null);
    });
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
    picked = e.value;
  }
  if (!picked) return { kind: "nothing", message: NOTHING };

  const expires = Date.now() + PICK_TOKEN_MINUTES * 60_000;
  const token = signPick(deps.config.jwtSecret, { v: 1, u: userId, p: picked.id, id: randomUUID(), exp: expires, r: picked.reason, b: req });
  return {
    kind: "proposal",
    place: {
      id: picked.id,
      name: picked.name,
      area: picked.area ?? null,
      category: picked.category ?? null,
      pricePerHeadKes: picked.priceFromKes ?? null,
    },
    time: req.proposedWindow,
    why: warn.has(picked.id) ? `${picked.reason} · ${warn.get(picked.id)}` : picked.reason,
    matchScore: picked.score,
    token,
    expiresAt: new Date(expires).toISOString(),
  };
}

// The tap ---------------------------------------------------------------------------------------

/** The place closed, or went back to "opening soon", after Tilly offered it. The tap gets a fresh pick. */
class PickNotOpen extends ApiError {
  constructor() {
    super(409, "conflict", "That place isn't open any more. Tap \"Let Tilly pick\" again.");
  }
}

/**
 * Tilly's place as the plan's one pitch, by Tilly. The place is checked again: it must still be
 * listed and open (not closed, and not still to open), and the pitch carries the group-level flags a real pitch carries. Called by
 * `createLoopPlan` while it makes a plan from a confirmed pick.
 */
export async function addConciergePitch(tx: Tx, planId: string, placeId: string, reason: string): Promise<void> {
  const [live] = await tx<{ ok: boolean }[]>`select private.place_is_live(${placeId}::uuid) as ok`;
  if (!live?.ok) throw new ApiError(404, "not_listed", "That place isn't listed any more.");
  const [shut] = await tx<{ id: string }[]>`
    select id from public.places where id = ${placeId} and status in ('closed_permanently', 'closed_temporarily', 'opening_soon')`;
  if (shut) throw new PickNotOpen();
  const state = await loadPlanState(tx, planId, { forUpdate: true, withProfiles: true, placesFor: [placeId] });
  const place = state.places?.find((p) => p.id === placeId);
  const ins = new Set(inMemberIds(state.plan));
  const members = (state.profiles ?? []).filter((m) => ins.has(m.id));
  const window = state.plan.agreedWindow ?? state.plan.suggestedWindow;
  const filter = place ? checkPlace(place, { members, limitOnly: state.guestLimits, window }) : { failures: [], unknowns: [] };
  const flags = flagsOf(filter.failures, "unknowns" in filter ? filter.unknowns : []);
  await tx`
    insert into public.pitches (plan_id, place_id, event_id, pitched_by, by_tilly, source, reason, hard_limit_flags)
    values (${planId}, ${placeId}, null, null, true, 'tilly', ${reason}, ${tx.json({ flags })})`;
  if (state.row.status === "gathering") await tx`update public.plans set status = 'voting', updated_at = now() where id = ${planId}`;
  // Its own trigger name, so it never counts against the plan's "picks" and "More ideas" caps.
  await tx`
    insert into public.agent_runs (agent, user_id, plan_id, trigger, model_tiers, tool_calls, cost_micro_usd, outcome, prompt_version)
    values ('suggest', ${state.row.organiserId}, ${planId}, 'concierge_pick', '{}', 1, 0, 'picked:1', 'suggest@plg3d')`;
}

function takenPlanId(e: unknown): boolean {
  const err = e as { code?: string; constraint_name?: string } | null;
  return err?.code === "23505" && err.constraint_name === "plans_pkey";
}

export function tillyPickHandlers(createPlan: CreateLoopPlan): Handlers {
  return {
    tillyPick: handler("tillyPick", ({ deps, user, body }) => proposeTillyPick(deps, user.userId, body, createPlan)),

    confirmTillyPick: handler("confirmTillyPick", async ({ deps, user, body }) => {
      const claims = readPick(deps.config.jwtSecret, body.token);
      if (!claims) throw bad("That pick isn't one of ours. Tap \"Let Tilly pick\" again.");
      // A token is for the person it was made for, whoever holds it.
      if (claims.u !== user.userId) throw forbidden("That pick was made for someone else.");
      const fresh = () => proposeTillyPick(deps, user.userId, claims.b, createPlan);
      if (claims.exp <= Date.now()) return fresh();
      // Paused since the proposal: `fresh` says so, and no plan is made.
      if (await agentOff(deps, "suggest", await citySlugFor(deps, user.userId, claims.b.cityId))) return fresh();
      // ps30: an advisory raised since the proposal counts at once: a hidden area's place is not confirmed.
      if (await placeHiddenAt(deps, "tilly_pick:confirm", claims.p, new Date(claims.b.proposedWindow.start))) return fresh();
      const [used] = await deps.db.service(user.userId, (tx) => tx<{ id: string }[]>`select id from public.plans where id = ${claims.id}`);
      if (used) return fresh();
      try {
        const planId = await deps.db.service(user.userId, (tx) =>
          createPlan(tx, user.userId, { ...claims.b, shape: "rsvp", options: [claims.p] }, { planId: claims.id, placeId: claims.p, reason: claims.r }),
        );
        return { kind: "created" as const, ...(await readPlanView(deps, planId, user.userId)) };
      } catch (e) {
        // Two taps at once: the second finds the row the first made.
        if (takenPlanId(e)) return fresh();
        // Closed (or not open yet) since the proposal: nothing was kept, and Tilly offers another place.
        if (e instanceof PickNotOpen) return fresh();
        throw e;
      }
    }),
  };
}
