/**
 * Votes cast with no internet wait here and send when the phone is back online (brand copy: "Your
 * vote is saved and will send when you're back online"). The latest vote per place wins. Kept per
 * account and per Plan, small enough for the keychain (at most 12 places in a Plan).
 */
import { ApiCallError, type Client } from "@tonightly/contracts";
import { removeKeys, type Kv } from "@/src/shell/kv";
import { inTurn } from "@/src/shell/turns";
import type { AppVote } from "../logic/huddle";

export interface QueuedVote {
  /** null = take my vote back. */
  value: AppVote | null;
  via: "list" | "swipe";
  at: number;
  /** "I decide" plans: the plan's `rev` on screen at the tap. It waits with the vote. */
  rev?: number;
}
export type PlanOutbox = Record<string, QueuedVote>;

const key = (userId: string, planId: string) => `tonightly.plan.outbox.${userId}.${planId}`;
const indexKey = (userId: string) => `tonightly.plan.outbox.${userId}`;
export const outboxKeys = { votes: key, index: indexKey };

/** Throws when the phone will not read it: an index taken for empty would leave votes nobody can find. */
async function planIndex(kv: Kv, userId: string): Promise<string[]> {
  const raw = await kv.get(indexKey(userId));
  try {
    const v = JSON.parse(raw ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function readOutbox(kv: Kv, userId: string, planId: string): Promise<PlanOutbox> {
  try {
    const raw = await kv.get(key(userId, planId));
    const v = raw ? (JSON.parse(raw) as PlanOutbox) : {};
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

async function writeOutbox(kv: Kv, userId: string, planId: string, box: PlanOutbox): Promise<void> {
  // The index names the plan before its votes are there and until they are gone, so sign-out always finds them.
  const keepIndex = (inIt: boolean) => inTurn(kv, indexKey(userId), async () => {
    const plans = await planIndex(kv, userId);
    if (plans.includes(planId) === inIt) return;
    await kv.set(indexKey(userId), JSON.stringify(inIt ? [...plans, planId] : plans.filter((p) => p !== planId)));
  });
  try {
    if (Object.keys(box).length) {
      await keepIndex(true);
      await kv.set(key(userId, planId), JSON.stringify(box));
    } else {
      await kv.remove(key(userId, planId));
      await keepIndex(false);
    }
  } catch {
    // The phone would not store it: the vote still sends when there is a connection.
  }
}

/** One change at a time per plan, so a vote queued during a flush is never written over. */
const chains = new Map<string, Promise<unknown>>();
function serial<T>(k: string, fn: () => Promise<T>): Promise<T> {
  const next = (chains.get(k) ?? Promise.resolve()).catch(() => undefined).then(fn);
  chains.set(k, next);
  return next;
}

function deliver(api: Client, planId: string, pitchId: string, v: QueuedVote): Promise<unknown> {
  if (!v.value) return api.call("clearVote", { params: { planId, pitchId } });
  return api.call("castVote", { params: { planId, pitchId }, body: { value: v.value, via: v.via, ...(v.rev === undefined ? {} : { rev: v.rev }) } });
}

export function queueVote(kv: Kv, userId: string, planId: string, pitchId: string, v: QueuedVote): Promise<PlanOutbox> {
  return serial(key(userId, planId), async () => {
    const box = await readOutbox(kv, userId, planId);
    box[pitchId] = v;
    await writeOutbox(kv, userId, planId, box);
    return box;
  });
}

/** A newer vote went through: an older queued one for that place must never be sent after it. */
export function dropQueued(kv: Kv, userId: string, planId: string, pitchId: string): Promise<PlanOutbox> {
  return serial(key(userId, planId), async () => {
    const box = await readOutbox(kv, userId, planId);
    if (pitchId in box) {
      delete box[pitchId];
      await writeOutbox(kv, userId, planId, box);
    }
    return box;
  });
}

export type SendOutcome = { status: "sent" | "queued"; left: number };

/**
 * Sends one vote in tap order: through the same chain as the queue, so a slow request that fails
 * later can never be queued behind (and then sent over) a newer tap. While older votes wait, this
 * one waits behind them. Throws only when the API refuses the vote for good.
 */
export function sendVote(api: Client, kv: Kv, userId: string, planId: string, pitchId: string, v: QueuedVote, timeoutMs = VOTE_TIMEOUT_MS, isCurrent: () => boolean = () => true): Promise<SendOutcome> {
  return serial(key(userId, planId), async () => {
    const box = await readOutbox(kv, userId, planId);
    const waiting = Object.keys(box).length > 0;
    // Written down before it is sent, so an app killed mid-request keeps the tap. Never replace a
    // later tap for this place with an earlier one.
    if (!box[pitchId] || box[pitchId]!.at <= v.at) box[pitchId] = v;
    await writeOutbox(kv, userId, planId, box);
    const left = () => Object.keys(box).length;
    // Someone else signed in while this waited its turn: it must not go out as their vote.
    if (waiting || !isCurrent()) return { status: "queued" as const, left: left() };
    try {
      await withTimeout<unknown>(deliver(api, planId, pitchId, v), timeoutMs);
      delete box[pitchId];
      await writeOutbox(kv, userId, planId, box);
      return { status: "sent" as const, left: left() };
    } catch (e) {
      if (isTemporary(e)) return { status: "queued" as const, left: left() };
      delete box[pitchId];
      await writeOutbox(kv, userId, planId, box);
      throw e;
    }
  });
}

/** A request that hangs (a half-open connection after a network switch) counts as no internet. */
export const VOTE_TIMEOUT_MS = 15_000;
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const timer = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new ApiCallError(0, "network", "The request timed out.")), ms);
  });
  return Promise.race([p, timer]).finally(() => clearTimeout(t));
}

export function isNetwork(e: unknown): boolean {
  return e instanceof ApiCallError && (e.code === "network" || e.status === 0);
}

/** Worth trying again later: no internet, the server busy or down, too many tries, or a token that ran out offline. */
export function isTemporary(e: unknown): boolean {
  if (!(e instanceof ApiCallError)) return false;
  return isNetwork(e) || e.status >= 500 || e.status === 408 || e.status === 429 || e.status === 401;
}

export interface FlushResult {
  sent: number;
  /** Votes the API refused for good (for example the Plan locked meanwhile), with its words. */
  dropped: Array<{ pitchId: string; message: string }>;
  /** Still waiting (no internet yet). */
  left: number;
}

/** Sends queued votes in the order they were cast. Stops at the first network failure, or once `userId` is no longer signed in. */
export function flushOutbox(api: Client, kv: Kv, userId: string, planId: string, timeoutMs = VOTE_TIMEOUT_MS, isCurrent: () => boolean = () => true, onDropped?: (pitchId: string, v: QueuedVote, message: string) => void): Promise<FlushResult> {
  return serial(key(userId, planId), () => flushNow(api, kv, userId, planId, timeoutMs, isCurrent, onDropped));
}

async function flushNow(api: Client, kv: Kv, userId: string, planId: string, timeoutMs: number, isCurrent: () => boolean, onDropped?: (pitchId: string, v: QueuedVote, message: string) => void): Promise<FlushResult> {
  const box = await readOutbox(kv, userId, planId);
  const out: FlushResult = { sent: 0, dropped: [], left: 0 };
  const entries = Object.entries(box).sort((a, b) => a[1].at - b[1].at);
  for (const [pitchId, v] of entries) {
    // The API speaks for whoever is signed in now: the rest are not theirs to send.
    if (!isCurrent()) break;
    try {
      await withTimeout<unknown>(deliver(api, planId, pitchId, v), timeoutMs);
      out.sent++;
      delete box[pitchId];
    } catch (e) {
      // Kept for later unless the API refused it for good (plan closed, place gone, not allowed).
      if (isTemporary(e)) break;
      const message = e instanceof Error ? e.message : "That vote could not be saved.";
      out.dropped.push({ pitchId, message });
      onDropped?.(pitchId, v, message);
      delete box[pitchId];
    }
  }
  out.left = Object.keys(box).length;
  await writeOutbox(kv, userId, planId, box);
  return out;
}

/**
 * Removes every queued vote of an account from this phone. The session store calls it whenever a session ends
 * (shell/phoneKeys.ts). Throws when something may be left; the index then stays, so another try finds the rest.
 */
export async function forgetPlanData(kv: Kv, userId: string): Promise<void> {
  const plans = await planIndex(kv, userId);
  await removeKeys(kv, plans.map((p) => key(userId, p)));
  await kv.remove(indexKey(userId));
}
