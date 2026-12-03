/**
 * "I'm home safe." for the crew, through the night route (`nightHomeSafe`: words and a time, never a
 * place), delivered even when the tap happened with no connection.
 *
 * One place sends it, with one guard per plan, so the button and the retries never post twice.
 * Retries: on the tap, whenever the app comes back to the front, and every minute while something
 * is still waiting, until it gets through. They run from the moment a night screen has been open in
 * this run of the app (an "I'm home" tap always happens on one). A cold start with something still
 * waiting retries as soon as any night screen opens. Request to B12: call `retryHomeSafe` at app
 * start too.
 */
import type { Client } from "@tonightly/contracts";
import { AppState } from "react-native";
import type { Kv } from "@/src/shell/kv";
import { loadHomeSafe, nightKeys, saveHomeSafe } from "./store";

const inFlight = new Map<string, Promise<boolean>>();
const listeners = new Set<() => void>();

/** Screens listen so they show "told" the moment a retry gets through. */
export function onHomeSafeTold(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Sends "I'm home safe." for one plan if it is waiting. True when the crew has been told. The route
 * call goes out once per plan (one guard, and `told` is kept), and the route itself keeps the first tap.
 * `isCurrent` says whether `userId` is still the account signed in: the API client always speaks
 * for whoever is signed in now, so nothing is ever sent for one account under another's name.
 */
export function tellCrew(api: Client, kv: Kv, userId: string, planId: string, isCurrent: () => boolean = () => true): Promise<boolean> {
  const key = `${userId}:${planId}`;
  const running = inFlight.get(key);
  if (running) return running;
  const p = (async () => {
    const s = await loadHomeSafe(kv, userId, planId);
    if (s.homeAt === null) return false;
    if (s.told) return true;
    if (!isCurrent()) return false;
    try {
      await api.call("nightHomeSafe", { params: { planId } });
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
export async function retryHomeSafe(api: Client, kv: Kv, userId: string, isCurrent: () => boolean = () => true): Promise<boolean> {
  if (!isCurrent()) return true;
  const ids = await waitingPlans(kv, userId);
  const done = await Promise.all(ids.map((id) => tellCrew(api, kv, userId, id, isCurrent)));
  return done.every(Boolean);
}

let started: { userId: string; isCurrent: () => boolean; stop: () => void } | null = null;

/** Starts the retries for this account (once per run; a new account replaces the old one). */
export function startHomeSafeRetries(api: Client, kv: Kv, userId: string, isCurrent: () => boolean, everyMs = 60_000, immediate = true): void {
  if (started?.userId === userId) return;
  started?.stop();
  let timer: ReturnType<typeof setInterval> | null = null;
  // Set once this run of retries is stopped: a retry still on its way then never starts a new timer,
  // and never stops the retries that replaced it (another account's).
  let stopped = false;
  const stop = () => {
    stopped = true;
    sub.remove();
    if (timer) clearInterval(timer);
    timer = null;
  };
  const run = async () => {
    if (stopped) return;
    // Signed out (or someone else signed in): stop for good.
    if (!isCurrent()) {
      if (started?.stop === stop) stopHomeSafeRetries();
      else stop();
      return;
    }
    const clear = await retryHomeSafe(api, kv, userId, isCurrent).catch(() => false);
    if (stopped) return;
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
  started = { userId, isCurrent, stop };
  // Right after a tap that just failed there is nothing new to try: wait for the first tick.
  if (immediate) void run();
  else timer = setInterval(() => void run(), everyMs);
}

/** Starts the minute-by-minute retries (after a tap that couldn't get through). */
export function homeSafeWaiting(api: Client, kv: Kv, userId: string, isCurrent: () => boolean): void {
  // Restart so the minute timer runs from now.
  if (started?.userId === userId) {
    started.stop();
    started = null;
  }
  startHomeSafeRetries(api, kv, userId, isCurrent, 60_000, false);
}

/** For tests. */
export function stopHomeSafeRetries(): void {
  started?.stop();
  started = null;
  inFlight.clear();
}

/** "Is `userId` still the account signed in?" from B12's session store. */
export function signedInAs(session: { getState(): { status: string; user?: { id: string } } }, userId: string): () => boolean {
  return () => {
    const st = session.getState();
    return st.status === "signedIn" && st.user?.id === userId;
  };
}
