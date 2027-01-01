/**
 * Random orders over a list that reads on: pages that are slow, fail or come in late, and the list changed in between.
 * A screen says what it draws (`look`) and how it is touched; this holds every answer back, lets them go in any order
 * and checks the screen after each step. Made-up rows only. The seed is in every failure, so an order can be run again.
 */
import { act } from "@testing-library/react";
import { expect } from "vitest";

export type Random = () => number;
/** The same numbers for the same seed (mulberry32). */
export function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: Random, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;

/** An answer held back: `page` of `list`, 0 for its first one. */
type Held = { list: string; page: number; asked: boolean; settle: (ok: boolean) => void };
export class Gate {
  waiting: Held[] = [];
  /** True during a step that asks for the next page. */
  asking = false;
  /** Waits to be let go; false: this answer is to fail. */
  hold = (list: string, page: number) => new Promise<boolean>((settle) => void this.waiting.push({ list, page, asked: this.asking, settle }));
}

/** What the screen draws: its rows, the number its count gives, whether it says there is more, and whether it says that a page failed. */
export type Look = { rows: string[]; count: number | null; more: boolean; failed: boolean };
export interface ListScreen {
  /** The rows of each list, page by page. Every page has at least one. */
  pages: Record<string, string[][]>;
  open: () => string;
  /** Null while the open list has no answer of its own yet. */
  look: () => Look | null;
  readOn: () => void;
  change: (r: Random) => void;
  /** The screen comes back into view. */
  again?: () => void;
}

/** Enough turns for an answer to be read and drawn, and for what it drew to ask for more. */
const settled = () => act(async () => {
  await new Promise((r) => setTimeout(r, 0));
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
});

export async function anyOrder(seed: number, s: ListScreen, gate: Gate, steps = 24): Promise<{ late: number }> {
  const r = seeded(seed);
  const told: string[] = [];
  const failures = new Set<string>();
  let late = 0;
  const why = (what: string) => `order ${seed}: ${what}\n${told.join("\n")}`;

  /** The pages of the open list on screen. Anything but its first pages, whole and in order, is a fault. */
  const check = (): { held: number; look: Look } | null => {
    const look = s.look();
    if (!look) return null;
    const pages = s.pages[s.open()]!;
    let held = 0;
    while (held < pages.length && pages.slice(0, held).flat().length < look.rows.length) held++;
    expect(look.rows, why("the rows")).toEqual(pages.slice(0, held).flat());
    expect(held, why("no row")).toBeGreaterThan(0);
    expect(look.more, why("there is more")).toBe(held < pages.length);
    if (look.count !== null) expect(look.count, why("the count")).toBe(look.rows.length);
    if (look.failed) expect([...failures], why("a failure of another list, or of another end")).toContain(`${s.open()} ${held}`);
    return { held, look };
  };
  const step = async (what: string, run: () => void) => {
    told.push(`${what} (open: ${s.open()})`);
    await act(async () => run());
    await settled();
  };
  const letGo = async (h: Held, ok: boolean) => {
    gate.waiting.splice(gate.waiting.indexOf(h), 1);
    const before = check();
    const here = h.list === s.open() && before?.held === h.page;
    if (h.page && !here) late++;
    if (ok) failures.delete(`${h.list} ${h.page}`);
    else failures.add(`${h.list} ${h.page}`);
    await step(`page ${h.page} of ${h.list} ${ok ? "lands" : "fails"}`, () => h.settle(ok));
    const after = check();
    // A page that was asked for at the end of this very list is added, or its failure is said.
    if (!h.asked || !here || !after) return;
    if (ok) expect(after.held, why("the next page is added")).toBe(h.page + 1);
    else expect(after.look.failed, why("the failure is said")).toBe(true);
  };
  const readOn = async () => {
    gate.asking = true;
    await step("read on", s.readOn);
    gate.asking = false;
  };

  await settled();
  for (let i = 0; i < steps; i++) {
    const firsts = gate.waiting.filter((h) => !h.page);
    const later = gate.waiting.filter((h) => h.page);
    const held = check()?.held ?? 0;
    const n = r();
    // Restless, half of the time: a list read past its second page is left while a page is still on its way, whether
    // that page is its own or the other list's.
    if (held > 1 && later.length && r() < 0.5) await step("change", () => s.change(r));
    else if (!held && firsts.length && r() < 0.5) await letGo(firsts.find((h) => h.list === s.open()) ?? firsts[0]!, true);
    else if (n < 0.35) await readOn();
    else if (n < 0.55) await step("change", () => s.change(r));
    else if (n < 0.6 && s.again) await step("again", s.again);
    else if (n < 0.8 && firsts.length) await letGo(pick(r, firsts), true);
    else if (later.length) {
      // Mostly once its own list is open again: a page that comes in while another list is open is the easy case.
      const own = later.filter((h) => h.list === s.open());
      if (own.length || r() < 0.3) await letGo(pick(r, own.length ? own : later), r() < 0.7);
      else await readOn();
    }
    else if (firsts.length) await letGo(pick(r, firsts), true);
    check();
  }
  // Every answer is in, then the open list is read to its end.
  const all = async () => {
    for (let n = 0; gate.waiting.length; n++) {
      expect(n, why("answers without end")).toBeLessThan(80);
      await letGo(gate.waiting[0]!, true);
    }
  };
  await all();
  for (let n = 0; check()?.look.more; n++) {
    expect(n, why("the end is never reached")).toBeLessThan(20);
    await readOn();
    await all();
  }
  const end = check();
  expect(end?.look.rows, why("the whole list")).toEqual(s.pages[s.open()]!.flat());
  expect(end?.look.failed, why("a failure after all was read")).toBe(false);
  return { late };
}
