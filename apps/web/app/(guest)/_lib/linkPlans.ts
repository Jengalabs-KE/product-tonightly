/**
 * Plan links opened in this browser, so someone with no account finds the plan again without digging for the
 * message (prototype v3 `guest-plans`, plan/24 row PF27). Only the link's code, the plan's title and day, and when
 * it was opened: no names, no answers. The guest's token is not here; it stays in its httpOnly cookie, one per
 * link, so this list opens nothing the browser could not already open. No imports: the guest page's first screen
 * stays light.
 */
export const LINK_PLANS_KEY = "tonightly.browser.linkPlans";
export const LINK_PLANS_MAX = 20;

/** `gone`: the link stopped working (called off, over, or switched off). It is not asked about again. */
export interface LinkPlan { code: string; title: string; date: string | null; openedAt: string; gone?: boolean }

/** The part of localStorage this needs, so tests can pass a plain object. */
export interface LinkStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

const CODE = /^[A-Za-z0-9_-]{6,16}$/;

function store(): LinkStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function valid(x: unknown): x is LinkPlan {
  const p = x as LinkPlan;
  return !!p && typeof p === "object" && typeof p.code === "string" && CODE.test(p.code) && typeof p.title === "string" &&
    (p.date === null || typeof p.date === "string") && typeof p.openedAt === "string";
}

export function parseLinkPlans(raw: string | null): LinkPlan[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.filter(valid).slice(0, LINK_PLANS_MAX) : [];
  } catch {
    return [];
  }
}

export function readLinkPlans(s: LinkStore | null = store()): LinkPlan[] {
  try {
    return parseLinkPlans(s?.getItem(LINK_PLANS_KEY) ?? null);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();

function write(s: LinkStore, list: LinkPlan[]): void {
  try {
    if (list.length === 0) s.removeItem(LINK_PLANS_KEY);
    else s.setItem(LINK_PLANS_KEY, JSON.stringify(list.slice(0, LINK_PLANS_MAX)));
  } catch {
    // Storage full or blocked: the plan simply isn't remembered. The link still works.
  }
  for (const l of listeners) l();
}

/** Newest first; opening the same link again moves it to the top. */
export function rememberLinkPlan(plan: Omit<LinkPlan, "openedAt" | "gone">, s: LinkStore | null = store(), now = new Date()): void {
  if (!s || !CODE.test(plan.code)) return;
  const rest = readLinkPlans(s).filter((p) => p.code !== plan.code);
  write(s, [{ code: plan.code, title: plan.title.slice(0, 80), date: plan.date, openedAt: now.toISOString() }, ...rest]);
}

/** The organiser may move a plan: keep its title and day current, without moving it in the list. */
export function updateLinkPlan(code: string, now: Pick<LinkPlan, "title" | "date">, s: LinkStore | null = store()): void {
  if (!s) return;
  const list = readLinkPlans(s);
  const title = now.title.slice(0, 80);
  if (!list.some((p) => p.code === code && (p.title !== title || p.date !== now.date))) return;
  write(s, list.map((p) => (p.code === code ? { ...p, title, date: now.date } : p)));
}

export function markLinkPlanGone(code: string, s: LinkStore | null = store()): void {
  if (s) write(s, readLinkPlans(s).map((p) => (p.code === code ? { ...p, gone: true } : p)));
}

export function removeLinkPlan(code: string, s: LinkStore | null = store()): void {
  if (s) write(s, readLinkPlans(s).filter((p) => p.code !== code));
}

export function clearLinkPlans(s: LinkStore | null = store()): void {
  if (s) write(s, []);
}

export function subscribeLinkPlans(cb: () => void): () => void {
  listeners.add(cb);
  if (typeof window !== "undefined") window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") window.removeEventListener("storage", cb);
  };
}

export function linkPlansSnapshot(): string {
  try {
    return store()?.getItem(LINK_PLANS_KEY) ?? "";
  } catch {
    return "";
  }
}
