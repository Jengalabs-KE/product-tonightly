/**
 * "I'm home safe." for the crew, delivered even when the tap happened with no connection.
 *
 * One place posts it, with one guard per plan, so the button and the retries never post twice.
 * Retries: on the tap, whenever the app comes back to the front, and every minute while something
 * is still waiting, until it gets through. They run from the moment a night screen has been open in
 * this run of the app (an "I'm home" tap always happens on one). A cold start with something still
 * waiting retries as soon as any night screen opens. Request to B12: call `retryHomeSafe` at app
 * start too.
 */
import type { Client } from "@tonightly/contracts";
import { AppState } from "react-native";
import type { Kv } from "@/src/shell/kv";
import { homeMessage } from "../logic/homeSafe";
import { loadHomeSafe, nightKeys, saveHomeSafe } from "./store";

const inFlight = new Map<string, Promise<boolean>>();
const listeners = new Set<() => void>();

/** Screens listen so they show "told" the moment a retry gets through. */
export function onHomeSafeTold(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Posts "I'm home safe." for one plan if it is waiting. True when the crew has been told. */
export function tellCrew(api: Client, kv: Kv, userId: string, planId: string): Promise<boolean> {
  const key = `${userId}:${planId}`;
  const running = inFlight.get(key);
  if (running) return running;
  const p = (async () => {
    const s = await loadHomeSafe(kv, userId, planId);
    if (s.homeAt === null) return false;
    if (s.told) return true;
    try {
      await api.call("postMessage", { params: { planId }, body: { body: homeMessage() } });
    } catch {
      return false;
    }
    // Read again: the person may have changed something while the post was on its way.
    const now = await loadHomeSafe(kv, userId, planId);
    await saveHomeSafe(kv, userId, planId, { ...now, told: true });
    listeners.forEach((fn) => fn());
    return true;
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

async function waitingPlans(kv: Kv, userId: string): Promise<string[]> {
  let ids: string[] = [];
  try {
    const v = JSON.parse((await kv.get(nightKeys.index(userId))) ?? "[]") as unknown;
    ids = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const id of ids) {
    const s = await loadHomeSafe(kv, userId, id);
    if (s.homeAt !== null && !s.told) out.push(id);
  }
  return out;
}

/** Tries every waiting "I'm home" for this account. True when nothing is left waiting. */
export async function retryHomeSafe(api: Client, kv: Kv, userId: string): Promise<boolean> {
  const ids = await waitingPlans(kv, userId);
  const done = await Promise.all(ids.map((id) => tellCrew(api, kv, userId, id)));
  return done.every(Boolean);
}

let started: { userId: string; stop: () => void } | null = null;

/** Starts the retries for this account (once per run; a new account replaces the old one). */
export function startHomeSafeRetries(api: Client, kv: Kv, userId: string, everyMs = 60_000): void {
  if (started?.userId === userId) return;
  started?.stop();
  let timer: ReturnType<typeof setInterval> | null = null;
  const run = async () => {
    const clear = await retryHomeSafe(api, kv, userId).catch(() => false);
    if (clear && timer) {
      clearInterval(timer);
      timer = null;
    } else if (!clear && !timer) {
      timer = setInterval(() => void run(), everyMs);
    }
  };
  const sub = AppState.addEventListener("change", (st) => {
    if (st === "active") void run();
  });
  started = {
    userId,
    stop: () => {
      sub.remove();
      if (timer) clearInterval(timer);
    },
  };
  void run();
}

/** Kicks the retries now (after a tap that couldn't get through). */
export function homeSafeWaiting(api: Client, kv: Kv, userId: string): void {
  if (started?.userId !== userId) startHomeSafeRetries(api, kv, userId);
  else void retryHomeSafe(api, kv, userId).then((clear) => {
    if (!clear) {
      // Make sure the minute timer runs.
      started?.stop();
      started = null;
      startHomeSafeRetries(api, kv, userId);
    }
  });
}

/** For tests. */
export function stopHomeSafeRetries(): void {
  started?.stop();
  started = null;
  inFlight.clear();
}
