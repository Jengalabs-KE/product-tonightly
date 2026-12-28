/**
 * The last answer of each load, kept for the app session, so a screen or a tab that was seen before draws at once while
 * it is read again (M9-06). Only loads that ask for it (`useLoad`'s `remember`) are kept: lists and pages a person
 * reads, never a form's starting values, a consent or food details. The account is part of every key, and everything
 * goes when the person leaves. It also goes after a block or a delete, so a removed thing is not drawn again.
 * No React here, so the node tests of the B17 caller can load it.
 */
import { forgetWithPerson } from "@/src/shell/personMemory";

/** Enough for a long walk through the app; the oldest goes first. */
export const KEPT_LOADS = 60;
const loads = new Map<string, unknown>();
forgetWithPerson(forgetLoads);
/** How often it was emptied: a read that set out before must not put its answer back. */
let emptied = 0;
/** How often something was taken off the screens (a block, a deleted Take), and the open pages to tell. */
let removals = 0;
const pages = new Set<() => void>();

export function forgetLoads(): void {
  emptied++;
  loads.clear();
}
export const timesEmptied = (): number => emptied;

/** After a block or a deleted Take: the memory goes, and the pages underneath stop drawing what they had read. */
export function forgetRemoved(): void {
  forgetLoads();
  removals++;
  pages.forEach((p) => p());
}
export const timesRemoved = (): number => removals;
export function onRemoved(page: () => void): () => void {
  pages.add(page);
  return () => void pages.delete(page);
}

export function recallLoad<T>(key: string): T | null {
  return (loads.get(key) as T | undefined) ?? null;
}

export function keepLoad(key: string, data: unknown): void {
  loads.delete(key);
  if (data === null || data === undefined) return;
  loads.set(key, data);
  if (loads.size > KEPT_LOADS) loads.delete(loads.keys().next().value as string);
}

export function forgetLoad(key: string): void {
  loads.delete(key);
}
