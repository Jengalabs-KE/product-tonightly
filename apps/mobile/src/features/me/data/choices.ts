/**
 * The choices that protect a person: who sees what, "I'm under 18", a follow or an unfollow, a consent turned off.
 * They are kept here, outside the pages, from the tap until the server has answered, so leaving the page loses nothing:
 *   - `useWanted` is what is on its way. A page draws it with "Saving…" beside it, never as something already done.
 *   - The server's answer is put into every open page that shows it, also over a read that set out before the save.
 *   - A choice that was refused, or that nobody confirmed, leaves a line until the person has read it (`Lost` on every
 *     Screen), and the open pages read again what the server has.
 * Choices of one queue go one after another, in the order tapped. A call that never answers is given up after
 * CHOICE_TIMEOUT_MS; if its answer comes later after all, the open pages read again.
 * In memory only, and it goes when the person does. An app closed on the way starts from what the server has.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { refused, sayError } from "./say";

/** As long as a plan's vote is waited for. */
export const CHOICE_TIMEOUT_MS = 15_000;
export const SAVING = "Saving…";

export interface Answers {
  profile: { privacy: { visits: "everyone" | "friends" | "only_me"; takes: "everyone" | "friends" | "only_me"; plans: "everyone" | "friends" | "only_me"; hideFromSearch: boolean } };
  account: unknown;
  consent: { type: string; granted: boolean; at: string };
  /** `user`: the person's row, when the page that asked had it. */
  follow: { userId: string; on: boolean; user?: unknown };
}
export type About = keyof Answers;

export interface Choice<T extends About, A extends Answers[T]> {
  about: T;
  /** What is chosen: "takes", a consent's type, a person's ID. */
  field: string;
  value: unknown;
  /** Names it in the line, after "That wasn't saved: ". */
  what: string;
  /** Choices that must not overtake each other share a queue. Default: all of the same `about`. */
  queue?: string;
  run: () => Promise<A>;
  /** The server has it. Waited for before the choice stops being drawn as on its way. */
  ok?: (answer: A) => unknown;
  /** Reads what the server has, when that is kept outside the pages. */
  read?: () => Promise<unknown>;
  /** A refusal does not prove that nothing was recorded: say only that it couldn't be confirmed. */
  unsure?: boolean;
}

type Wanted = { n: number; value: unknown; done: Promise<boolean> };
type Page = { about: About; saved: (answer: never) => void; read: () => unknown };
let wanted: ReadonlyMap<string, Wanted> = new Map();
/** The lines still to be read, by choice. */
let lost: ReadonlyMap<string, string> = new Map();
/** The newest try of each choice, answered or not. */
const tries = new Map<string, number>();
const queues = new Map<string, Promise<unknown>>();
const pages = new Set<Page>();
const listeners = new Set<() => void>();
let last = 0;
/** The "no"s the server has taken, by choice: when each was taken, counted by `taken`. */
const takenNo = new Map<string, number>();
let taken = 0;
/** The "no"s after which nobody can say what the server ends up with, counted by `taken` too: no answer came, or a yes was on its way. */
const unsureNo = new Map<string, number>();
/** The yeses on their way (`sendYes`), also those that were given up. */
const yesOut = new Set<{ key: string }>();
/** Tries up to here were made by someone who has left. */
let left = 0;
const changed = () => listeners.forEach((l) => l());
forgetWithPerson(() => {
  wanted = new Map();
  lost = new Map();
  tries.clear();
  queues.clear();
  takenNo.clear();
  unsureNo.clear();
  yesOut.clear();
  left = last;
  changed();
});

const without = <V>(m: ReadonlyMap<string, V>, key: string): ReadonlyMap<string, V> => new Map([...m].filter(([k]) => k !== key));
const keyOf = (about: About, field: string) => `${about}:${field}`;

const NO_ANSWER = new Error("no answer in time");
function inTime<A>(call: Promise<A>): Promise<A> {
  let t: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_r, no) => { t = setTimeout(() => no(NO_ANSWER), CHOICE_TIMEOUT_MS); });
  return Promise.race([call, late]).finally(() => clearTimeout(t));
}

function lineFor(what: string, e: unknown, unsure = false): string {
  if (e === NO_ANSWER) return `We couldn't confirm that was saved: ${what}. Plansy didn't answer in time. Check it, and try again if you need to.`;
  return `${!unsure && refused(e) ? "That wasn't saved" : "We couldn't confirm that was saved"}: ${what}. ${sayError(e)}`;
}

/** Sends a choice. Resolves once it is settled: true when the server has it. */
export function choose<T extends About, A extends Answers[T]>(c: Choice<T, A>): Promise<boolean> {
  const key = keyOf(c.about, c.field);
  const was = wanted.get(key);
  // The same choice again while it is on its way: it is one choice.
  if (was && Object.is(was.value, c.value)) return was.done;
  const n = ++last;
  tries.set(key, n);
  const gone = () => n <= left;
  /** A yes still on its way may reach the server after this no. */
  const crossed = c.value === false && [...yesOut].some((y) => y.key === key);
  const readAgain = () => {
    for (const p of pages) if (p.about === c.about) void p.read();
    void c.read?.().catch(() => undefined);
  };
  const go = async (): Promise<boolean> => {
    if (gone()) return false;
    const call = c.run();
    let failed: { e: unknown } | null = null;
    let tookLine = false;
    try {
      const answer = await inTime(call);
      if (gone()) return false;
      await c.ok?.(answer);
      if (gone()) return false;
      if (c.value === false) takenNo.set(key, ++taken);
      if (crossed) unsureNo.set(key, ++taken);
      for (const p of pages) if (p.about === c.about) p.saved(answer as never);
    } catch (e) {
      if (gone()) return false;
      failed = { e };
      if (c.value === false && !refused(e)) unsureNo.set(key, ++taken);
    }
    // An older try has nothing to say once a newer one is waiting.
    const newest = tries.get(key) === n;
    if (newest) {
      wanted = without(wanted, key);
      // Saved: an older try's line, also one a late answer left while this one was on its way, has nothing left to say.
      // The older one may have landed last all the same: then the pages show what the server has.
      tookLine = !failed && lost.has(key);
      lost = failed ? new Map(lost).set(key, lineFor(c.what, failed.e, c.unsure)) : without(lost, key);
      changed();
    }
    if (failed || tookLine) readAgain();
    if (failed) {
      if (failed.e === NO_ANSWER) void call.then(late, lateFailure);
    }
    return !failed;
  };
  /** It failed after it was given up. It may have landed on top of something newer all the same: read what the server has. */
  const lateFailure = () => {
    if (!gone() && tries.get(key) !== n) readAgain();
  };
  /** The answer came after it was given up. */
  const late = (answer: A) => {
    if (gone()) return;
    // Something newer was chosen since, and this one may have landed on top of it: nobody can say which the server kept.
    if (tries.get(key) !== n) lost = new Map(lost).set(key, lineFor(c.what, NO_ANSWER));
    else {
      lost = without(lost, key);
      void c.ok?.(answer);
    }
    if (c.value === false) takenNo.set(key, ++taken);
    changed();
    readAgain();
  };
  const queue = `${c.about}:${c.queue ?? ""}`;
  const before = queues.get(queue);
  // Drawn before it is sent, and the first of a queue goes out in the tap itself.
  let settled!: (ok: boolean | Promise<boolean>) => void;
  const done = new Promise<boolean>((r) => (settled = r));
  wanted = new Map(wanted).set(key, { n, value: c.value, done });
  lost = without(lost, key);
  changed();
  const next = (before ? before.then(go) : go()).finally(() => {
    if (queues.get(queue) === next) queues.delete(queue);
  });
  queues.set(queue, next);
  settled(next);
  return done;
}

/** What is on its way for a choice, or undefined. For code outside a page. */
export const wantedNow = (about: About, field: string): unknown => wanted.get(keyOf(about, field))?.value;

/**
 * For a read of a yes that is about to set out: the answer says whether it was taken back meanwhile, so it cannot be
 * trusted. True while a "no" is on its way, and for one the server took after this was called.
 */
export function takenBack(about: About, field: string): () => boolean {
  const at = taken;
  return () => wantedNow(about, field) === false || (takenNo.get(keyOf(about, field)) ?? 0) > at;
}

/**
 * For a yes that is about to be sent. Call what it gives back once, when the answer is in: true when the yes was saved
 * and counts. It does not when a newer "no" was saved, was lost or is still on its way, or when the person has left.
 */
export function sendYes(about: About, field: string): (saved: boolean) => boolean {
  const key = keyOf(about, field);
  const back = takenBack(about, field);
  const at = taken;
  const mine = { key };
  yesOut.add(mine);
  return (saved) => {
    if (!yesOut.delete(mine)) return false;
    const counts = saved && !back() && (unsureNo.get(key) ?? 0) <= at;
    // Asked once: from here on the server's yes is this one.
    if (counts) unsureNo.delete(key);
    return counts;
  };
}

/** A "no" was given and nobody can say whether the server kept it: a yes it still shows means "ask again", until a new yes is saved. */
export const inDoubt = (about: About, field: string): boolean => unsureNo.has(keyOf(about, field));

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** What is on its way, for drawing: `wanted("takes")` is the value, or undefined when nothing is. */
export function useWanted(about: About): <V = boolean>(field: string) => V | undefined {
  const now = useSyncExternalStore(subscribe, () => wanted, () => wanted);
  return <V,>(field: string) => now.get(keyOf(about, field))?.value as V | undefined;
}

/** An open page that shows these choices: how it takes the server's answer, and how it reads again. */
export function useKept<T extends About>(about: T, saved: (answer: Answers[T]) => void, read: () => unknown): void {
  const ref = useRef({ saved, read });
  useEffect(() => {
    ref.current = { saved, read };
  });
  useEffect(() => {
    const page: Page = { about, saved: (a) => ref.current.saved(a), read: () => ref.current.read() };
    pages.add(page);
    return () => void pages.delete(page);
  }, [about]);
}

/** The lines that nobody has read yet. */
export function useLost(): string[] {
  const now = useSyncExternalStore(subscribe, () => lost, () => lost);
  return [...now.values()];
}

/** The person has read them. */
export function readLost(): void {
  lost = new Map();
  changed();
}
