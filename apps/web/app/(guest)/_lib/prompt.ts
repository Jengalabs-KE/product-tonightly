/** W4 bookkeeping: which Plans have shown the "get the app" prompt in this browser. */
const KEY = "tn.guest.app-prompt.v1";

/** Has the prompt been shown for this Plan? Remembers up to 50 Plans. */
export function promptSeen(planId: string, store: Pick<Storage, "getItem"> | null): boolean {
  try {
    const list = JSON.parse(store?.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) && list.includes(planId);
  } catch {
    return false;
  }
}

export function markPromptSeen(planId: string, store: Pick<Storage, "getItem" | "setItem"> | null): void {
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? "[]") as unknown;
    const list = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
    if (!list.includes(planId)) store?.setItem(KEY, JSON.stringify([...list, planId].slice(-50)));
  } catch {
    // Storage blocked: the prompt may show again next time. That is the safe side.
  }
}
