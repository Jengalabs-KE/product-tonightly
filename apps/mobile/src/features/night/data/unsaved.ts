/**
 * What the person wants of the home safe check while the phone has not kept it: a save on its way, and an "I'm home"
 * the phone would not save. Every reader of the check asks here first (`store.ts`), so "I'm home" is sent from memory
 * at once, and once it is sent it is never sent again in this run. Any other change that was refused is dropped: what
 * the phone kept before it holds, and the pages are told.
 */
import { forgetWithPerson } from "@/src/shell/personMemory";
import type { HomeSafeSettings } from "../logic/homeSafe";

export interface Held {
  userId: string;
  planId: string;
  s: HomeSafeSettings;
  /** The phone said no. False while it has not answered. */
  refused: boolean;
}

const keyOf = (userId: string, planId: string) => `${userId}:${planId}`;
const held = new Map<string, Held>();
/** Goes up with every save asked for: a read that began before one is old. */
let asked = 0;
/** `refused`: the change the phone would not keep, or null when this is only news. */
type Listener = (refused: HomeSafeSettings | null) => void;
const pages = new Map<string, Set<Listener>>();

export const savesAsked = (): number => asked;
export const heldCheck = (userId: string, planId: string): Held | null => held.get(keyOf(userId, planId)) ?? null;
export const heldChecks = (userId: string): Held[] => [...held.values()].filter((h) => h.userId === userId);
/** An "I'm home" that is only in memory and that the crew has not had. */
export const homeUnsaved = (userId: string, planId: string): boolean => {
  const h = heldCheck(userId, planId);
  return !!h && h.s.homeAt !== null && !h.s.told;
};

const tell = (h: Held, refused: HomeSafeSettings | null) => [...(pages.get(keyOf(h.userId, h.planId)) ?? [])].forEach((fn) => fn(refused));

/** A page that shows this check hears when a save ends, or is refused. */
export function onSaveEnded(userId: string, planId: string, fn: Listener): () => void {
  const key = keyOf(userId, planId);
  const all = pages.get(key) ?? new Set<Listener>();
  pages.set(key, all.add(fn));
  return () => {
    all.delete(fn);
    if (!all.size && pages.get(key) === all) pages.delete(key);
  };
}
/** Is a page open that shows this check? */
export const checkShown = (userId: string, planId: string): boolean => pages.has(keyOf(userId, planId));

export function hold(userId: string, planId: string, s: HomeSafeSettings): Held {
  asked++;
  const h = { userId, planId, s, refused: false };
  held.set(keyOf(userId, planId), h);
  return h;
}

/** The save ended. Nothing is done for one that a newer save took the place of. */
export function saveEnded(h: Held, kept: boolean): void {
  const key = keyOf(h.userId, h.planId);
  if (held.get(key) !== h) return;
  if (!kept && h.s.homeAt !== null) h.refused = true;
  else held.delete(key);
  tell(h, kept ? null : h.s);
}

export function letGo(userId: string, planId: string): void {
  held.delete(keyOf(userId, planId));
}
export function forgetHeld(): void {
  held.clear();
}
forgetWithPerson(forgetHeld);
