// Plans kept in this browser by someone with no account (F4; plan/24 row PF27). The rules are in
// @tonightly/contracts (kept-plans.ts); this is where the web keeps the list.
import { KEPT_PLANS_MAX, moveKeptPlans, parseKeptPlan, type Client, type KeptPlan } from "@tonightly/contracts";
import type { KeptStore } from "../session/browserKept";

export const BROWSER_PLANS_KEY = "tonightly.browser.plans";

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

const listeners = new Set<() => void>();

function write(s: KeptStore, list: KeptPlan[]): boolean {
  let ok = true;
  try {
    if (list.length === 0) s.removeItem(BROWSER_PLANS_KEY);
    else s.setItem(BROWSER_PLANS_KEY, JSON.stringify(list));
  } catch {
    ok = false;
  }
  for (const l of listeners) l();
  return ok;
}

/** "full": there are already as many as a browser keeps. "failed": storage is off or blocked, so nothing was kept. */
export function keepPlan(s: KeptStore | null, plan: KeptPlan): "kept" | "full" | "failed" {
  if (!s || !parseKeptPlan(plan)) return "failed";
  const list = readKeptPlans(s);
  if (list.length >= KEPT_PLANS_MAX) return "full";
  return write(s, [plan, ...list]) ? "kept" : "failed";
}

export function removeKeptPlan(s: KeptStore | null, id: string): void {
  if (s) write(s, readKeptPlans(s).filter((p) => p.id !== id));
}

export function clearKeptPlans(s: KeptStore | null): void {
  if (s) write(s, []);
}

export function subscribeKeptPlans(cb: () => void): () => void {
  listeners.add(cb);
  if (typeof window !== "undefined") window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") window.removeEventListener("storage", cb);
  };
}

function mark(s: KeptStore, id: string, sentAt: string | undefined): void {
  write(s, readKeptPlans(s).map((p) => (p.id === id ? { ...p, sentAt } : p)));
}

/** One move at a time across tabs (no lock in old browsers). */
async function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  return locks ? (locks.request("tn-kept-move", fn) as Promise<T>) : fn();
}

/**
 * After sign-in: the kept plans (or just `only`) become plans in the account and leave this browser.
 * `again` is the person's yes to adding one the account seems to have already.
 */
export async function moveBrowserPlans(api: Pick<Client, "call">, s: KeptStore | null, only?: string, now = new Date(), again = false) {
  return oneAtATime(() =>
    moveKeptPlans({
      plans: readKeptPlans(s).filter((p) => only === undefined || p.id === only),
      read: (id) => readKeptPlans(s).find((p) => p.id === id),
      create: (body) => api.call("createPlan", { body }),
      listPlans: () => api.call("listPlans"),
      onSending: (id, at) => { if (s) mark(s, id, at); },
      onRefused: (id) => { if (s) mark(s, id, undefined); },
      onMoved: (id) => removeKeptPlan(s, id),
      again,
      now,
    }),
  );
}
