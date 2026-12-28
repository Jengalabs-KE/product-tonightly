/**
 * Whatever the order of reads, failed reads, taps, late or lost answers, leaving the page and coming back, and changes on
 * another phone: at the end every allergy and diet that nobody took off is on the account. All five needs of the page are
 * tapped, and what they stand for is also added on the other phone. The orders are drawn from a fixed seed, so a failure
 * comes back the same. Made-up people only.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { C_SEN } from "@/src/shell/consents";
import { router } from "@/src/shell/__tests__/setup";
import { FOOD_NEEDS } from "../model";
import { NeedsScreen } from "../screens/Needs";
import { harness } from "./harness";

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

/** Every need on the page, with the facts it stands for. */
const NEEDS: Record<string, string[]> = Object.fromEntries(FOOD_NEEDS.map((n) => [n.label, [...(n.allergies ?? []), ...(n.diet ?? [])]]));
const OF_A_NEED = Object.values(NEEDS).flat();
const DIET = ["halal", "vegetarian", "no_pork", "vegan", "pescatarian"];
const START = [...OF_A_NEED, "shellfish", "sesame", "vegan"];
const ELSEWHERE = ["egg", "soy", "fish", "dairy", "pescatarian"];
const listOf = (fact: string) => (DIET.includes(fact) ? "diet" : "allergies");

/** Numbers from 0 up to 1, the same for the same seed. */
function numbers(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function Page() {
  const [n, setN] = useState(0);
  const [shown, setShown] = useState(true);
  return <><button data-testid="leave" onClick={() => setShown(false)} /><button data-testid="come" onClick={() => { setN(n + 1); setShown(true); }} />{shown ? <NeedsScreen key={n} /> : null}</>;
}
const moment = (turns: number) => act(async () => { for (let i = 0; i < turns; i++) await new Promise((r) => setTimeout(r, 0)); });
const chip = (name: string) => screen.queryByText(name)?.closest<HTMLElement>('[role="button"]') ?? null;

/** A need that stands for more than one fact. */
const WIDE = Object.keys(NEEDS).filter((n) => NEEDS[n]!.length > 1);

/** `half`: the account starts with a part of a wide need, and that need is the one tapped most. */
async function run(seed: number, half = false) {
  vi.clearAllMocks();
  const next = numbers(seed);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const h = await harness();
  await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
  /** Every fact that must be there at the end. */
  const mustStay = new Set(START.filter(() => next() < 0.5));
  // Drawn only when it is used, so the orders of the other sets stay as they were.
  const wide = half ? pick(WIDE) : "";
  if (half) {
    NEEDS[wide]!.forEach((f) => mustStay.delete(f));
    mustStay.add(pick(NEEDS[wide]!));
  }
  await h.deps.api.call("putMySensitive", { body: { allergies: [...mustStay].filter((f) => listOf(f) === "allergies"), diet: [...mustStay].filter((f) => listOf(f) === "diet") } });
  const onAccount = () => {
    const s = h.api.savedSensitive() as Record<"allergies" | "diet" | "faithRules", string[]> | null;
    return s ? [...new Set([...s.allergies, ...s.diet, ...s.faithRules])] : [];
  };
  /** What was there under a need before it was ticked here. */
  const under = new Map<string, string[]>();
  /** Added on the other phone to a need that is on here. It stays as long as nobody taps that need off. */
  const joined = new Set<string>();
  /** Added on the other phone and then tapped off here with the need: there or gone, both are right. */
  const either = new Set<string>();
  /** Needs tapped off here that the page does not call saved yet. */
  const offUnsaved = new Set<string>();
  const waiting: Array<() => void> = [];
  const steps: string[] = [`start: ${[...mustStay].join(", ")}`];
  const said = () => `seed ${seed}: ${steps.join(" > ")}`;

  const tap = (name: string) => {
    const el = chip(name);
    if (!el) return;
    const facts = NEEDS[name]!;
    if (el.getAttribute("aria-selected") === "true") {
      for (const f of facts) {
        if (joined.delete(f)) either.add(f);
        if (!(under.get(name) ?? []).includes(f)) mustStay.delete(f);
      }
      under.delete(name);
      offUnsaved.add(name);
      steps.push(`off ${name}`);
    } else {
      const there = facts.filter((f) => mustStay.has(f));
      // The whole need was added on the other phone and this page has not seen it yet: the tap here says the same.
      if (there.length === facts.length) there.forEach((f) => joined.add(f));
      else if (there.length > 0) under.set(name, there);
      for (const f of facts) {
        mustStay.add(f);
        if (either.delete(f)) joined.add(f);
      }
      offUnsaved.delete(name);
      steps.push(`on ${name}`);
    }
    fireEvent.click(el);
  };
  const doing: Record<string, () => void> = {
    tap: () => tap(half && next() < 0.6 ? wide : pick(Object.keys(NEEDS))),
    tapTwice: () => { const n = pick(Object.keys(NEEDS)); tap(n); tap(n); },
    fail: () => h.api.failNext(503, "unavailable", "Try again."),
    late: () => void waiting.push(h.api.hold(pick(["GET /me/sensitive", "PUT /me/sensitive"]), pick(["before", "after"] as const))),
    lost: () => h.api.lose("PUT /me/sensitive"),
    answer: () => waiting.shift()?.(),
    leave: () => fireEvent.click(screen.getByTestId("leave")),
    come: () => fireEvent.click(screen.getByTestId("come")),
    tryAgain: () => { const b = screen.queryByTestId("needs-look-again"); if (b) fireEvent.click(b); },
    done: () => { const b = screen.queryByTestId("done"); if (b) fireEvent.click(b); },
    elsewhere: () => {
      const f = pick(next() < 0.6 ? OF_A_NEED : ELSEWHERE);
      const need = Object.keys(NEEDS).find((n) => NEEDS[n]!.includes(f));
      // Tapped off here, not saved yet, and put on there: nobody can say which of the two came last.
      if (need && offUnsaved.has(need)) return;
      steps.push(`add ${f}`);
      const isOn = need !== undefined && NEEDS[need]!.every((x) => mustStay.has(x));
      if (isOn && !onAccount().includes(f)) joined.add(f);
      if (!onAccount().includes(f)) h.api.addFood(listOf(f), f);
      mustStay.add(f);
      either.delete(f);
    },
  };
  const names = ["tap", "tap", "tap", "tap", "tapTwice", "fail", "late", "lost", "answer", "answer", "leave", "come", "come", "tryAgain", "done", "elsewhere", "elsewhere"];

  render(h.wrap(<Page />));
  for (let i = 0; i < 14; i++) {
    const name = pick(names);
    if (!name.startsWith("tap")) steps.push(name);
    doing[name]!();
    await moment(pick([0, 1, 4, 10]));
    if (screen.queryByText(/^Saved, with your yes|^No food needs saved/)) offUnsaved.clear();
  }
  // The connection is back. The person opens the page and taps Done until it goes on.
  while (waiting.length > 0) waiting.shift()!();
  await moment(20);
  fireEvent.click(screen.getByTestId("come"));
  await moment(20);
  router.push.mockClear();
  for (let i = 0; i < 12 && router.push.mock.calls.length === 0; i++) {
    doing.tryAgain!();
    await moment(10);
    doing.done!();
    await moment(20);
  }
  expect(router.push.mock.calls, said()).toEqual([["/moved"]]);
  const known = (list: Iterable<string>) => [...list].filter((f) => !either.has(f)).sort();
  expect(known(onAccount()), said()).toEqual(known(mustStay));
  cleanup();
}

it.each(Array.from({ length: 12 }, (_, i) => i))("no food need is lost, and none comes back, in any order (set %i)", async (set) => {
  for (let i = 0; i < 10; i++) await run(set * 10 + i + 1);
}, 60_000);

it.each(Array.from({ length: 4 }, (_, i) => i))("an allergy that was there before the need it belongs to stays when the need is tapped off (set %i)", async (set) => {
  for (let i = 0; i < 10; i++) await run(1000 + set * 10 + i, true);
}, 60_000);
