// Plans kept in this browser by someone with no account (F4; plan/24 row PF27). The rules are in
// @tonightly/contracts (kept-plans.ts), with light copies in lightKept.ts; this is where the web keeps the list.
import { ApiCallError, type Client, type KeptPlan } from "@tonightly/contracts";
import type { KeptStore } from "../session/browserKept";
import { BROWSER_PLANS_KEY, tellKeptPlans } from "./keptList";
import { KEPT_PLANS_MAX, parseKeptPlan } from "./lightKept";
import { moverCode } from "./moverCode";

export { BROWSER_PLANS_KEY, clearKeptPlans, subscribeKeptPlans } from "./keptList";

export function parseKeptPlans(raw: string | null): KeptPlan[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.flatMap((x) => parseKeptPlan(x) ?? []).slice(0, KEPT_PLANS_MAX) : [];
  } catch {
    return [];
  }
}

export function readKeptPlans(s: KeptStore | null): KeptPlan[] {
  try {
    return parseKeptPlans(s?.getItem(BROWSER_PLANS_KEY) ?? null);
  } catch {
    return [];
  }
}

export function writeKeptPlans(s: KeptStore, list: KeptPlan[]): boolean {
  let ok = true;
  try {
    if (list.length === 0) s.removeItem(BROWSER_PLANS_KEY);
    else s.setItem(BROWSER_PLANS_KEY, JSON.stringify(list));
  } catch {
    ok = false;
  }
  tellKeptPlans();
  return ok;
}

/** "full": there are already as many as a browser keeps. "failed": storage is off or blocked, so nothing was kept. */
export function keepPlan(s: KeptStore | null, plan: KeptPlan): "kept" | "full" | "failed" {
  if (!s || !parseKeptPlan(plan)) return "failed";
  const list = readKeptPlans(s);
  if (list.length >= KEPT_PLANS_MAX) return "full";
  return writeKeptPlans(s, [plan, ...list]) ? "kept" : "failed";
}

export function removeKeptPlan(s: KeptStore | null, id: string): void {
  if (s) writeKeptPlans(s, readKeptPlans(s).filter((p) => p.id !== id));
}

function mark(s: KeptStore, id: string, sentAt: string | undefined): void {
  writeKeptPlans(s, readKeptPlans(s).map((p) => (p.id === id ? { ...p, sentAt } : p)));
}

/** The longest one call of a move may take: it holds the lock every tab waits for. */
export const MOVE_CALL_MS = 20_000;

/** No answer in time is like a lost reply: the plan may or may not have been made, so it is kept, still marked. */
function inTime<T>(call: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new ApiCallError(0, "network", "No answer in time.")), MOVE_CALL_MS);
    call.then(resolve, reject).finally(() => clearTimeout(t));
  });
}

/** One move at a time across tabs (no lock in old browsers). */
async function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  return locks ? (locks.request("tn-kept-move", fn) as Promise<T>) : fn();
}

/** The code that moves plans, or an ApiCallError when it does not arrive in time. */
async function mover() {
  try {
    return await inTime(moverCode());
  } catch (e) {
    // As the client itself does: a page left open while a new version went out is told apart.
    if (!(e instanceof ApiCallError)) await (await import("../lib/stale-page").catch(() => null))?.downloadFailed(e);
    throw new ApiCallError(0, "network", "");
  }
}

/**
 * After sign-in: the kept plans (or just `only`) become plans in the account and leave this browser.
 * `again` is the person's yes to adding one the account seems to have already.
 * Throws an ApiCallError when the code for it cannot be downloaded: then nothing was sent and nothing changed here.
 */
export async function moveBrowserPlans(api: Pick<Client, "call">, s: KeptStore | null, only?: string, now = new Date(), again = false) {
  const moveKeptPlans = await mover();
  return oneAtATime(() =>
    moveKeptPlans({
      plans: readKeptPlans(s).filter((p) => only === undefined || p.id === only),
      read: (id) => readKeptPlans(s).find((p) => p.id === id),
      create: (body) => inTime(api.call("createPlan", { body })),
      listPlans: () => inTime(api.call("listPlans")),
      onSending: (id, at) => { if (s) mark(s, id, at); },
      onRefused: (id) => { if (s) mark(s, id, undefined); },
      onMoved: (id) => removeKeptPlan(s, id),
      again,
      now,
    }),
  );
}
