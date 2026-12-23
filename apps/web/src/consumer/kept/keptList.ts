// The kept-plans entry in this browser, without the plan rules: the session provider is on every page and only
// ever clears it, so it must not pull the schemas into the first screen (first-screen budget, apps/web/scripts).
import type { KeptStore } from "../session/browserKept";

export const BROWSER_PLANS_KEY = "tonightly.browser.plans";

const listeners = new Set<() => void>();

export function tellKeptPlans(): void {
  for (const l of listeners) l();
}

export function clearKeptPlans(s: KeptStore | null): void {
  try {
    s?.removeItem(BROWSER_PLANS_KEY);
  } catch {
    // Storage off: nothing is kept.
  }
  tellKeptPlans();
}

export function subscribeKeptPlans(cb: () => void): () => void {
  listeners.add(cb);
  if (typeof window !== "undefined") window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") window.removeEventListener("storage", cb);
  };
}
