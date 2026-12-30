/**
 * The link and the picked place, kept on the phone while someone signs in from Save from a link, so both are still
 * there afterwards. Read once, and ignored when old. Cleared at sign-out (shell/phoneKeys.ts).
 */
import type { Kv } from "@/src/shell/kv";
import type { FoundPlace } from "./SaveLinkScreen";

export const SAVE_LINK_KEY = "plansy.savelink";
const KEEP_MS = 30 * 60_000;

export interface KeptLink {
  pasted: string;
  term: string;
  pick: (Pick<FoundPlace, "id" | "name" | "category" | "subcategory"> & { areaId?: FoundPlace["areaId"] }) | null;
}

/** A failed write never blocks sign-in. */
export async function keepLink(kv: Kv, { pasted, term, pick }: KeptLink, now = Date.now()): Promise<void> {
  const place = pick ? { id: pick.id, name: pick.name, category: pick.category, subcategory: pick.subcategory, areaId: pick.areaId } : null;
  await kv.set(SAVE_LINK_KEY, JSON.stringify({ pasted, term, pick: place, at: now })).catch(() => undefined);
}

export async function readKeptLink(kv: Kv, now = Date.now()): Promise<KeptLink | null> {
  try {
    const v = JSON.parse((await kv.get(SAVE_LINK_KEY)) ?? "null") as (KeptLink & { at: number }) | null;
    if (!v || typeof v.pasted !== "string" || typeof v.term !== "string" || !(now - v.at < KEEP_MS)) return null;
    return { pasted: v.pasted, term: v.term, pick: v.pick ?? null };
  } catch {
    return null;
  }
}

export const forgetKeptLink = (kv: Kv): Promise<void> => kv.remove(SAVE_LINK_KEY).catch(() => undefined);
