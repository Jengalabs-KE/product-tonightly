/**
 * What a plan still has to tell its person after the page they tapped on has gone: why a change was refused. One line per
 * change, kept per account and plan until it is read or the same change is tried again. Any open page of the plan shows
 * it, or the next one that opens. Also how an answer that came late asks the open pages to read the plan again.
 * In memory only; it goes when the person does.
 */
import { forgetWithPerson } from "@/src/shell/personMemory";

const told = new Map<string, Map<string, string>>();
const listeners = new Set<() => void>();
const readers = new Set<{ plan: string; read: () => void }>();
const changed = () => listeners.forEach((l) => l());
forgetWithPerson(() => {
  told.clear();
  changed();
});

/** `about`: which change it is ("time", "in:<person>"), so a new try replaces only its own line. */
export function tell(plan: string, about: string, line: string): void {
  told.set(plan, new Map(told.get(plan)).set(about, line));
  changed();
}

/** Without `about`: every line of the plan. With `only`: not when a newer line about it stands there. */
export function untell(plan: string, about?: string, only?: string): void {
  if (about !== undefined && only !== undefined && told.get(plan)?.get(about) !== only) return;
  const lines = new Map(about === undefined ? undefined : told.get(plan));
  if (about !== undefined) lines.delete(about);
  if (lines.size) told.set(plan, lines);
  else if (!told.delete(plan)) return;
  changed();
}

export const toldLine = (plan: string | null): string | null => (plan && told.has(plan) ? [...told.get(plan)!.values()].join(" ") : null);

export function onTold(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** Open pages of a plan register how they read it again. */
export function onReread(plan: string, read: () => void): () => void {
  const r = { plan, read };
  readers.add(r);
  return () => void readers.delete(r);
}
export const reread = (plan: string): void => readers.forEach((r) => { if (r.plan === plan) r.read(); });
