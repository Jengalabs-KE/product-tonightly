/**
 * What a plan still has to tell its person: why a change was refused. One line per change, kept per account and plan
 * until it is read, the same change is tried again, or a read of the plan shows that the plan holds the change after
 * all. Any open page of the plan shows it, or the next one that opens. Every try has a number, and only the newest one
 * may tell: an older one that gives up late has nothing to say about a newer one that was saved.
 * In memory only; it goes when the person does.
 */
import { forgetWithPerson } from "@/src/shell/personMemory";
import type { PlanBundle } from "./usePlan";

export interface Told {
  /** What did not happen ("Your time answer wasn't saved."). */
  lost: string;
  /** The same, when the plan could not be read after it ("We couldn't check if your time answer was saved."). */
  unsure: string;
  /** Why, in the server's words. */
  reason: string;
  /** Whether the plan was read after the refusal, and did not hold the change. */
  known: boolean;
  /** Does the plan hold the change? Nothing when this read does not say. */
  held: (b: PlanBundle) => boolean | undefined;
  /** The page that asked is open and shows the reason itself: how it takes it back. No line is shown for it. */
  takeBack?: () => void;
  /** The same page: how it says the change was not saved, once a read shows that. */
  knownNow?: () => void;
}

const told = new Map<string, Map<string, Told & { at: number }>>();
const tries = new Map<string, number>();
const listeners = new Set<() => void>();
const readers = new Set<{ plan: string; read: () => Promise<PlanBundle | null> }>();
let lastTry = 0;
/** Counts the lines, so a read knows which ones stood when it set out. */
let lines = 0;
/** Tries up to here were made by someone who has left. */
let left = 0;
const changed = () => listeners.forEach((l) => l());
forgetWithPerson(() => {
  told.clear();
  tries.clear();
  left = lastTry;
  changed();
});

const keyOf = (plan: string, about: string) => `${plan} ${about}`;

/** Starts a try of a change ("time", "in:<person>") and clears what the last one left to say. The number is a time too. */
export function newTry(plan: string, about: string): number {
  lastTry = Math.max(lastTry + 1, Date.now());
  tries.set(keyOf(plan, about), lastTry);
  untell(plan, about);
  return lastTry;
}
export const isNewest = (plan: string, about: string, n: number): boolean => n > left && (tries.get(keyOf(plan, about)) ?? 0) <= n;

export function tell(plan: string, about: string, line: Told): void {
  told.set(plan, new Map(told.get(plan)).set(about, { ...line, at: ++lines }));
  changed();
}

export function untell(plan: string, about: string): void {
  const line = told.get(plan)?.get(about);
  if (!line) return;
  const rest = new Map(told.get(plan));
  rest.delete(about);
  if (rest.size) told.set(plan, rest);
  else told.delete(plan);
  line.takeBack?.();
  changed();
}

const shown = (plan: string) => [...(told.get(plan) ?? [])].filter(([, t]) => !t.takeBack);

/** The person has read the lines of this plan. */
export const readAll = (plan: string): void => shown(plan).forEach(([about]) => untell(plan, about));

export const linesSoFar = (): number => lines;

/**
 * The plan was read: a line about a change it holds goes, and one that could not be checked now can be said for sure.
 * `since`: `linesSoFar` when the read set out. An older read says nothing about a newer line.
 */
export function check(plan: string, b: PlanBundle, since: number): void {
  for (const [about, t] of told.get(plan) ?? []) {
    if (t.at > since) continue;
    const held = t.held(b);
    if (held) untell(plan, about);
    else if (held === false && !t.known) {
      tell(plan, about, { ...t, known: true });
      t.knownNow?.();
    }
  }
}

/** What did not happen, each with its reason. A reason that several share is said once, after them. */
export function sayOnce(lines: ReadonlyArray<{ what: string | null; reason: string }>): string | null {
  const by = new Map<string, Set<string>>();
  for (const { what, reason } of lines) {
    const said = by.get(reason) ?? new Set<string>();
    by.set(reason, what ? said.add(what) : said);
  }
  return [...by].map(([reason, what]) => [...what, reason].join(" ")).join(" ") || null;
}

/** Every line of the plan. */
export const toldLine = (plan: string | null): string | null =>
  plan ? sayOnce(shown(plan).map(([, t]) => ({ what: t.known ? t.lost : t.unsure, reason: t.reason }))) : null;

export function onTold(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** Open pages of a plan register how they read it again. */
export function onReread(plan: string, read: () => Promise<PlanBundle | null>): () => void {
  const r = { plan, read };
  readers.add(r);
  return () => void readers.delete(r);
}
export const reread = (plan: string): Array<Promise<PlanBundle | null>> => [...readers].filter((r) => r.plan === plan).map((r) => r.read());
