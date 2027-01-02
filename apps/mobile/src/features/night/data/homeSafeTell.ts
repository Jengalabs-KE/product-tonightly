/**
 * "I'm home safe." for the crew, through the night route (`nightHomeSafe`: words and a time, never a
 * place), delivered even when the tap happened with no connection.
 *
 * One place sends it, with one guard per plan, so the button and the retries never post twice.
 * Retries: on the tap, whenever the app comes back to the front, and every minute while something
 * is still waiting, until it gets through. They run while someone is signed in. A cold start with something still
 * waiting, or a sign-in, starts them too (`bootShell` in shell/Shell.tsx).
 */
import type { Client } from "@tonightly/contracts";
import { AppState } from "react-native";
import type { Kv } from "@/src/shell/kv";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { signedInAs } from "@/src/shell/session";
import { tooLate, type HomeSafeSettings } from "../logic/homeSafe";
import { loadHomeSafe, nightKeys, readCheck, saveHomeSafe } from "./store";
import { forgetHeld, heldChecks } from "./unsaved";

export { signedInAs };

/** Why it won't go: the plan isn't on right now, the person is no longer on it, or the tap is over 12 hours old (never sent). */
export type Refusal = "not-on" | "left" | "late";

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
  late: "It's been more than 12 hours, so your \"I'm home\" wasn't sent.",
};

/** The refusal in an outcome, or null when it isn't one. */
export function refusalOf(o: TellOutcome): Refusal | null {
  return o === "not-on" || o === "left" || o === "late" ? o : null;
}

/** The words to show for a refusal, or null when the outcome isn't one. */
export function refusedText(o: TellOutcome): string | null {
  const r = refusalOf(o);
  return r ? HOME_SAFE_REFUSED_TEXT[r] : null;
}

/**
 * The route's own answers, read from the HTTP status: 409 = the plan isn't decided right now (called
 * off, expired or opened again), 403 or 404 = the person is no longer on it. Everything else (no
 * connection, 5xx, 429, 401) is "couldn't reach", so it retries. So is any answer our API did not write, such as a
 * wifi log-in page: the client gives those the code "unavailable" (not JSON) or "internal" (someone else's JSON).
 * Reads the error by shape, so it works whichever copy of the client class threw it.
 */
export function outcomeOfError(e: unknown): TellOutcome {
  const { status, code } = (typeof e === "object" && e !== null ? e : {}) as { status?: unknown; code?: unknown };
  if (code === "unavailable" || code === "internal") return "waiting";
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
const listeners = new Set<() => void>();
const settled = new Set<(userId: string, planId: string) => void>();
const unseen = new Set<(userId: string, planId: string, at: number) => void>();

/** Screens listen so they show "told" the moment a retry gets through. */
export function onHomeSafeTold(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Runs when a try ends for good: the crew was told, or the route refused (`homeSafeRefusal` says which). */
export function onHomeSafeSettled(fn: (userId: string, planId: string) => void): () => void {
  settled.add(fn);
  return () => settled.delete(fn);
}

/** Runs when an "I'm home" won't go and no screen is there to say so. `at`: when they tapped. */
export function onHomeSafeUnseen(fn: (userId: string, planId: string, at: number) => void): () => void {
  unseen.add(fn);
  return () => unseen.delete(fn);
}

/** It won't go, and the screen it was tapped on is not there to say so. Said once: not when they have read it already. */
export async function sayUnseen(kv: Kv, userId: string, planId: string): Promise<void> {
  const s = await loadHomeSafe(kv, userId, planId);
  if (s.homeAt !== null && !s.told && !s.said) unseen.forEach((fn) => fn(userId, planId, s.homeAt!));
}

/** The plan is closed to this person, as the plan's own route said: an "I'm home" still waiting won't be taken. */
export async function planClosed(kv: Kv, userId: string, planId: string): Promise<void> {
  refused.set(`${userId}:${planId}`, "left");
  await sayUnseen(kv, userId, planId);
}

/** Why the route refused this plan earlier in this run, or null. */
export function homeSafeRefusal(userId: string, planId: string): Refusal | null {
  return refused.get(`${userId}:${planId}`) ?? null;
}

/**
 * Sends "I'm home safe." for one plan if it is waiting, and says how it ended: "told", "waiting"
 * (couldn't reach Plansy: retries), or "not-on" / "left" / "late" (refused, or too old to send: no retry, show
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
    // The one place it is sent from, so no button and no retry sends it late: the crew would read the wrong time.
    if (tooLate(s.homeAt)) {
      refused.set(key, "late");
      settled.forEach((fn) => fn(userId, planId));
      return "late";
    }
    try {
      await api.call("nightHomeSafe", { params: { planId } });
    } catch (e) {
      const o = outcomeOfError(e);
      if (!newest()) return o;
      const r = refusalOf(o);
      // Couldn't reach Plansy: whatever the route said before, this plan is waiting for a connection again.
      if (r) {
        refused.set(key, r);
        settled.forEach((fn) => fn(userId, planId));
      } else refused.delete(key);
      return o;
    }
    // An answer that comes late still counts, but not for an account that has signed out.
    if (!isCurrent()) return "told";
    refused.delete(key);
    tells.set(key, (tells.get(key) ?? 0) + 1);
    // Read again: the person may have changed something while the post was on its way.
    const now = (await readCheck(kv, userId, planId)) ?? s;
    if (now.homeAt === null) return "told";
    keepTold(kv, userId, planId, now);
    settled.forEach((fn) => fn(userId, planId));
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

/**
 * The crew knows. Not waited for, and it holds from here on: never sent twice. If the phone won't keep it, what it has of
 * this check goes, so that the next start neither asks nor sends again.
 */
export function keepTold(kv: Kv, userId: string, planId: string, s: HomeSafeSettings): void {
  void saveHomeSafe(kv, userId, planId, { ...s, told: true }).catch(() => kv.remove(nightKeys.homeSafe(userId, planId)).catch(() => undefined));
}

/** An "I'm home" of this plan is on its way now. */
export const sendingHome = (userId: string, planId: string): boolean => inFlight.has(`${userId}:${planId}`);

/** Every "I'm home" the crew has not had, also when it was refused or is too old, and one that is only in memory. `said`: the person has read that. */
export async function untoldHomes(kv: Kv, userId: string): Promise<Array<{ planId: string; at: number; said: boolean }>> {
  let ids: string[] = [];
  try {
    const v = JSON.parse((await kv.get(nightKeys.index(userId))) ?? "[]") as unknown;
    ids = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    ids = [];
  }
  for (const h of heldChecks(userId)) if (!ids.includes(h.planId)) ids.push(h.planId);
  const out: Array<{ planId: string; at: number; said: boolean }> = [];
  for (const planId of ids) {
    const s = await loadHomeSafe(kv, userId, planId);
    if (s.homeAt !== null && !s.told) out.push({ planId, at: s.homeAt, said: s.said === true });
  }
  return out;
}

/** The plans whose "I'm home" is still waiting to go. Not one that was refused (it would get the same answer) or is too old. */
export async function waitingPlans(kv: Kv, userId: string): Promise<string[]> {
  return (await untoldHomes(kv, userId)).filter((h) => !homeSafeRefusal(userId, h.planId) && !tooLate(h.at)).map((h) => h.planId);
}

/**
 * Tries every waiting "I'm home" for this account. True when nothing is left to retry (refused plans don't retry). One
 * that is refused here, or became too old, has no screen to say so: `onHomeSafeUnseen` does.
 */
export async function retryHomeSafe(api: Client, kv: Kv, userId: string, isCurrent: () => boolean = () => true): Promise<boolean> {
  if (!isCurrent()) return true;
  const open = (await untoldHomes(kv, userId)).filter((h) => !homeSafeRefusal(userId, h.planId));
  const done = await Promise.all(open.map((h) => tellCrewOutcome(api, kv, userId, h.planId, isCurrent)));
  for (const [i, h] of open.entries()) if (refusalOf(done[i]!) && isCurrent()) await sayUnseen(kv, userId, h.planId);
  return done.every((o) => o !== "waiting");
}

/**
 * Before signing out, which deletes an "I'm home" that has not gone: one more try, for a few seconds. True when a crew
 * still hasn't been told, also because this try was refused, so the person can be asked first.
 */
export async function crewNotToldYet(api: Client, kv: Kv, userId: string, isCurrent: () => boolean, waitMs = LAST_TRY_MS): Promise<boolean> {
  const before = await waitingPlans(kv, userId);
  if (!before.length) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), waitMs);
  });
  await Promise.race([retryHomeSafe(api, kv, userId, isCurrent).catch(() => false), waited]).finally(() => clearTimeout(timer));
  return (await untoldHomes(kv, userId)).some((h) => before.includes(h.planId));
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

/** Stops the retries and forgets every try: at sign-out, and in tests. */
export function stopHomeSafeRetries(): void {
  started?.stop();
  started = null;
  inFlight.clear();
  refused.clear();
  tells.clear();
  forgetHeld();
}
forgetWithPerson(stopHomeSafeRetries);
