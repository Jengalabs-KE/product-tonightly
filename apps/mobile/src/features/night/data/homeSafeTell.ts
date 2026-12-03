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

/** Why the route refused: the plan isn't on right now, or the person is no longer on it. */
export type Refusal = "not-on" | "left";

/** How one try ended. "waiting" is the only one that retries: Plansy couldn't be reached. */
export type TellOutcome = "told" | "waiting" | Refusal;

/**
 * What to show when the route refuses (neither retries by itself). The 409 words are neutral on
 * purpose: the route answers 409 for a plan that was called off, but also for one that expired or
 * that the organiser opened again, and the status alone does not say which.
 */
export const HOME_SAFE_REFUSED_TEXT: Record<Refusal, string> = {
  "not-on": "This plan isn't on right now.",
  left: "You're no longer on this plan.",
};

/** The refusal in an outcome, or null when it isn't one. */
export function refusalOf(o: TellOutcome): Refusal | null {
  return o === "not-on" || o === "left" ? o : null;
}

/** The words to show for a refusal, or null when the outcome isn't one. */
export function refusedText(o: TellOutcome): string | null {
  const r = refusalOf(o);
  return r ? HOME_SAFE_REFUSED_TEXT[r] : null;
}

/**
 * The route's own answers, read from the HTTP status: 409 = the plan isn't decided right now (called
 * off, expired or opened again), 403 or 404 = the person is no longer on it. Everything else (no
 * connection, 5xx, 429, 401) is "couldn't reach", so it retries. Reads `status` by shape, so it works
 * whichever copy of the client class threw it.
 */
export function outcomeOfError(e: unknown): TellOutcome {
  const status = typeof e === "object" && e !== null ? (e as { status?: unknown }).status : undefined;
  if (status === 409) return "not-on";
  if (status === 403 || status === 404) return "left";
  return "waiting";
}

const inFlight = new Map<string, Promise<TellOutcome>>();
/**
 * Plans the route refused this run. Background retries skip them: asking again by itself would get
 * the same answer. The person can ask once more with "Check again" on the Home safe screen (one route
 * call per tap). If that call works the crew is told; if it can't reach Plansy the refusal is
 * forgotten and the plan waits for a connection like any other.
 */
const refused = new Map<string, Refusal>();
const listeners = new Set<() => void>();

/** Screens listen so they show "told" the moment a retry gets through. */
export function onHomeSafeTold(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Why the route refused this plan earlier in this run, or null. */
export function homeSafeRefusal(userId: string, planId: string): Refusal | null {
  return refused.get(`${userId}:${planId}`) ?? null;
}

/**
<<<<<<< HEAD
 * Sends "I'm home safe." for one plan if it is waiting, and says how it ended: "told", "waiting"
 * (couldn't reach Plansy: retries), or "not-on" / "left" (the route refused: no retry, show
 * `refusedText`). The route call goes out once per plan (one guard, and `told` is kept), and the route
 * itself keeps the first tap. `isCurrent` says whether `userId` is still the account signed in: the API
 * client always speaks for whoever is signed in now, so nothing is ever sent for one account under
 * another's name.
=======
 * Sends "I'm home safe." for one plan if it is waiting. True when the crew has been told. The route
 * call goes out once per plan (one guard, and `told` is kept), and the route itself keeps the first tap.
 * `isCurrent` says whether `userId` is still the account signed in: the API client always speaks
 * for whoever is signed in now, so nothing is ever sent for one account under another's name.
>>>>>>> origin/main
 */
export function tellCrewOutcome(api: Client, kv: Kv, userId: string, planId: string, isCurrent: () => boolean = () => true): Promise<TellOutcome> {
  const key = `${userId}:${planId}`;
  const running = inFlight.get(key);
  if (running) return running;
  const p = (async (): Promise<TellOutcome> => {
    const s = await loadHomeSafe(kv, userId, planId);
    if (s.homeAt === null) return "waiting";
    if (s.told) return "told";
    if (!isCurrent()) return "waiting";
    try {
      await api.call("nightHomeSafe", { params: { planId } });
<<<<<<< HEAD
    } catch (e) {
      const o = outcomeOfError(e);
      const r = refusalOf(o);
      // Couldn't reach Plansy: whatever the route said before, this plan is waiting for a connection again.
      if (r) refused.set(key, r);
      else refused.delete(key);
      return o;
=======
    } catch {
      return false;
>>>>>>> origin/main
    }
    refused.delete(key);
    // Read again: the person may have changed something while the post was on its way.
    const now = await loadHomeSafe(kv, userId, planId);
    await saveHomeSafe(kv, userId, planId, { ...now, told: true });
    listeners.forEach((fn) => fn());
    return "told";
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

/** True when the crew has been told (the yes/no form of `tellCrewOutcome`). */
export async function tellCrew(api: Client, kv: Kv, userId: string, planId: string, isCurrent: () => boolean = () => true): Promise<boolean> {
  return (await tellCrewOutcome(api, kv, userId, planId, isCurrent)) === "told";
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
    // A plan the route refused is not waiting for a connection: asking again would get the same answer.
    if (s.homeAt !== null && !s.told && !refused.has(`${userId}:${id}`)) out.push(id);
  }
  return out;
}

/** Tries every waiting "I'm home" for this account. True when nothing is left to retry (refused plans don't retry). */
export async function retryHomeSafe(api: Client, kv: Kv, userId: string, isCurrent: () => boolean = () => true): Promise<boolean> {
  if (!isCurrent()) return true;
  const ids = await waitingPlans(kv, userId);
  const done = await Promise.all(ids.map((id) => tellCrewOutcome(api, kv, userId, id, isCurrent)));
  return done.every((o) => o !== "waiting");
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
  refused.clear();
}

/** "Is `userId` still the account signed in?" from B12's session store. */
export function signedInAs(session: { getState(): { status: string; user?: { id: string } } }, userId: string): () => boolean {
  return () => {
    const st = session.getState();
    return st.status === "signedIn" && st.user?.id === userId;
  };
}
