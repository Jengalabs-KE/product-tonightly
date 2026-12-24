/**
 * Whatever the order of reads, failed reads, taps, late or lost answers, leaving the page and coming back, and changes on
 * another phone: at the end every allergy that nobody took off is on the account. The orders are drawn from a fixed
 * seed, so a failure comes back the same. Made-up people only.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { C_SEN } from "@/src/shell/consents";
import { router } from "@/src/shell/__tests__/setup";
import { NeedsScreen } from "../screens/Needs";
import { harness } from "./harness";

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

const NEEDS: Record<string, string[]> = { "Nut allergy": ["peanut", "tree_nut"], "Gluten-free": ["gluten"], Halal: [], Vegetarian: [] };
const START = ["peanut", "tree_nut", "gluten", "shellfish", "sesame"];
const ELSEWHERE = ["egg", "soy", "fish", "dairy"];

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

async function run(seed: number) {
  vi.clearAllMocks();
  const next = numbers(seed);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const h = await harness();
  await h.deps.api.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: C_SEN.version, surface: "ios.onboarding" } });
  /** Every allergy that must be there at the end. */
  const mustStay = new Set(START.filter(() => next() < 0.5));
  await h.deps.api.call("putMySensitive", { body: { allergies: [...mustStay] } });
  /** What was there under a need before it was ticked here. */
  const under = new Map<string, string[]>();
  const waiting: Array<() => void> = [];
  const steps: string[] = [`start: ${[...mustStay].join(", ")}`];
  const said = () => `seed ${seed}: ${steps.join(" > ")}`;

  const tap = (name: string) => {
    const el = chip(name);
    if (!el) return;
    const facts = NEEDS[name]!;
    if (el.getAttribute("aria-selected") === "true") {
      for (const f of facts) if (!(under.get(name) ?? []).includes(f)) mustStay.delete(f);
      under.delete(name);
      steps.push(`off ${name}`);
    } else {
      const there = facts.filter((f) => mustStay.has(f));
      if (there.length > 0) under.set(name, there);
      for (const f of facts) mustStay.add(f);
      steps.push(`on ${name}`);
    }
    fireEvent.click(el);
  };
  const doing: Record<string, () => void> = {
    tap: () => tap(pick(Object.keys(NEEDS))),
    tapTwice: () => { const n = pick(Object.keys(NEEDS)); tap(n); tap(n); },
    fail: () => h.api.failNext(503, "unavailable", "Try again."),
    late: () => void waiting.push(h.api.hold(pick(["GET /me/sensitive", "PUT /me/sensitive"]), pick(["before", "after"] as const))),
    lost: () => h.api.lose("PUT /me/sensitive"),
    answer: () => waiting.shift()?.(),
    leave: () => fireEvent.click(screen.getByTestId("leave")),
    come: () => fireEvent.click(screen.getByTestId("come")),
    tryAgain: () => { const b = screen.queryByTestId("needs-look-again"); if (b) fireEvent.click(b); },
    done: () => { const b = screen.queryByTestId("done"); if (b) fireEvent.click(b); },
    elsewhere: () => { const a = pick(ELSEWHERE); h.api.addAllergy(a); mustStay.add(a); },
  };
  const names = ["tap", "tap", "tap", "tap", "tapTwice", "fail", "late", "lost", "answer", "answer", "leave", "come", "come", "tryAgain", "done", "elsewhere"];

  render(h.wrap(<Page />));
  for (let i = 0; i < 14; i++) {
    const name = pick(names);
    if (!name.startsWith("tap")) steps.push(name);
    doing[name]!();
    await moment(pick([0, 1, 4, 10]));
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
  const saved = ((h.api.savedSensitive()?.allergies ?? []) as string[]).slice().sort();
  expect(saved, said()).toEqual([...mustStay].sort());
  cleanup();
}

it.each(Array.from({ length: 12 }, (_, i) => i))("no allergy is lost, and none comes back, in any order (set %i)", async (set) => {
  for (let i = 0; i < 10; i++) await run(set * 10 + i + 1);
}, 60_000);
