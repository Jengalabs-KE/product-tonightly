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
import { signedInAs } from "@/src/shell/session";
import { loadHomeSafe, nightKeys, saveHomeSafe } from "./store";

export { signedInAs };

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

/**
 * The app's calls have no time limit of their own. After this long one try ends as "waiting" and lets go, so the button
 * and the retries send a new one. The route keeps the first tap, so a try that does arrive late does no harm.
 */
export const TELL_WAIT_MS = 30_000;
/** At sign-out: how long to wait for an "I'm home" that has not gone yet before asking the person. */
export const LAST_TRY_MS = 5_000;

const inFlight = new Map<string, Promise<TellOutcome>>();
/**
 * Plans the route refused this run. Background retries skip them: asking again by itself would get
 * the same answer. The person can ask once more with "Check again" on the Home safe screen (one route
 * call per tap). If that call works the crew is told; if it can't reach Plansy the refusal is
 * forgotten and the plan waits for a connection like any other.
 */
const refused = new Map<string, Refusal>();
/** Counts the times a plan's crew was told, so a try that fails after an earlier one got through never says the opposite. */
const tells = new Map<string, number>();
/** Plans whose "I'm home" had not gone when the account ended on this phone. Forgotten at the next sign-in. */
const lost = new Set<string>();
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
 * Sends "I'm home safe." for one plan if it is waiting, and says how it ended: "told", "waiting"
 * (couldn't reach Plansy: retries), or "not-on" / "left" (the route refused: no retry, show
 * `refusedText`). The route call goes out once per plan (one guard, and `told` is kept), and the route
 * itself keeps the first tap. `isCurrent` says whether `userId` is still the account signed in: the API
 * client always speaks for whoever is signed in now, so nothing is ever sent for one account under
 * another's name. It always ends: after `TELL_WAIT_MS` with no answer it is "waiting".
 */
export function tellCrewOutcome(api: Client, kv: Kv, userId: string, planId: string, isCurrent: () => boolean = () => true): Promise<TellOutcome> {
  const key = `${userId}:${planId}`;
  const running = inFlight.get(key);
  if (running) return running;
  // False once this try was given up on, or the account signed out.
  const newest = () => inFlight.get(key) === p;
  const send = async (): Promise<TellOutcome> => {
    const s = await loadHomeSafe(kv, userId, planId);
    if (s.homeAt === null) return "waiting";
    if (s.told) return "told";
    if (!isCurrent()) return "waiting";
    try {
      await api.call("nightHomeSafe", { params: { planId } });
    } catch (e) {
      const o = outcomeOfError(e);
      if (!newest()) return o;
      const r = refusalOf(o);
      // Couldn't reach Plansy: whatever the route said before, this plan is waiting for a connection again.
      if (r) refused.set(key, r);
      else refused.delete(key);
      return o;
    }
    // An answer that comes late still counts, but not for an account that has signed out.
    if (!isCurrent()) return "told";
    refused.delete(key);
    tells.set(key, (tells.get(key) ?? 0) + 1);
    // Read again: the person may have changed something while the post was on its way.
    const now = await loadHomeSafe(kv, userId, planId);
    if (now.homeAt === null) return "told";
    await saveHomeSafe(kv, userId, planId, { ...now, told: true });
    listeners.forEach((fn) => fn());
    return "told";
  };
  const before = tells.get(key);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<TellOutcome>((resolve) => {
    timer = setTimeout(() => {
      if (newest()) refused.delete(key);
      resolve("waiting");
    }, TELL_WAIT_MS);
  });
  const p: Promise<TellOutcome> = Promise.race([send(), waited])
    .then((o) => (tells.get(key) !== before ? "told" : o))
    .finally(() => {
      clearTimeout(timer);
      if (newest()) inFlight.delete(key);
    });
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

/**
 * Before signing out, which deletes an "I'm home" that has not gone: one more try, for a few seconds. True when a crew
 * still hasn't been told, so the person can be asked first.
 */
export async function crewNotToldYet(api: Client, kv: Kv, userId: string, isCurrent: () => boolean, waitMs = LAST_TRY_MS): Promise<boolean> {
  if (!(await waitingPlans(kv, userId)).length) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), waitMs);
  });
  const done = await Promise.race([retryHomeSafe(api, kv, userId, isCurrent).catch(() => false), waited]).finally(() => clearTimeout(timer));
  return !done && (await waitingPlans(kv, userId)).length > 0;
}

/** The account is ending on this phone: remembers which plans' "I'm home" is deleted unsent, so the screen can say so. */
export async function noteLostHomeSafe(kv: Kv, userId: string): Promise<void> {
  for (const id of await waitingPlans(kv, userId)) lost.add(id);
}
export const homeSafeLost = (planId: string): boolean => lost.has(planId);
export const forgetLostHomeSafe = (): void => lost.clear();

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

/** Stops the retries and forgets every try: at sign-out, and in tests. */
export function stopHomeSafeRetries(): void {
  started?.stop();
  started = null;
  inFlight.clear();
  refused.clear();
  tells.clear();
}
