// @vitest-environment jsdom
// The next card on the swipe view: the keyboard goes on to it when it was on the card before. All data is made up.
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PlanData } from "./usePlan";

const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../session/SessionProvider")>()),
  useSession: () => ({ api }),
}));

const { Pitches, preloadPitchParts } = await import("./Pitches");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pitch = (id: string, name: string) => ({ id, status: "active", mine: false, byTilly: false, flags: [], target: { name, category: "food", pricePerHeadMinor: null, currency: "KES", ageLimit: null, checkedAt: null } });
const start = {
  plan: { id: "p", status: "voting", myState: "in", myRole: "member", loop: null, pitchAllowance: { limit: 0, left: 0, used: 0 } },
  pitches: [pitch("a", "Made-up Grill"), pitch("b", "Made-up Cafe"), pitch("c", "Made-up Bar")],
  votes: new Map(),
  totals: null,
} as unknown as PlanData;

function Page() {
  const [data, setData] = useState(start);
  useEffect(() => { addLater = () => setData((d) => ({ ...d, pitches: [...d.pitches, pitch("d", "Made-up Garden")] }) as PlanData); }, []);
  return <Pitches data={data} onChange={() => undefined} patch={(fn) => setData(fn)} />;
}

let addLater: () => void;
let root: Root;
let box: HTMLElement;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
const card = () => box.querySelector<HTMLElement>(".tn-swipe-top")!;
const named = () => card().getAttribute("aria-label")!.split(".")[0];
const arrow = (key: string) => act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
const button = (start: string) => [...box.querySelectorAll<HTMLButtonElement>(".plw-swipe button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent)!.startsWith(start))!;

beforeEach(async () => {
  api.call.mockReset().mockResolvedValue(undefined);
  await preloadPitchParts();
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root.render(<Page />));
  await act(async () => { const tab = [...box.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) => b.textContent === "Swipe")!; tab.focus(); tab.click(); });
  await settle();
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

it("after a vote by key on the card the keyboard is on the next card, and the next key votes there", async () => {
  expect(document.activeElement).toBe(card());
  await arrow("ArrowRight");
  await settle();
  expect(named()).toBe("Made-up Cafe");
  expect(document.activeElement).toBe(card());
  await arrow("ArrowLeft");
  await settle();
  expect(named()).toBe("Made-up Bar");
  expect(document.activeElement).toBe(card());
  expect(api.call).toHaveBeenCalledTimes(2);
});

it("goes back with the card when a vote did not go through", async () => {
  let fail!: () => void;
  api.call.mockImplementation(() => new Promise((_done, no) => (fail = () => no(new Error("made up")))));
  await arrow("ArrowRight");
  await act(async () => fail());
  await settle();
  expect(named()).toBe("Made-up Grill");
  expect(document.activeElement).toBe(card());
});

it("is not put on the card for somebody who has it elsewhere", async () => {
  const other = document.body.appendChild(document.createElement("input"));
  await act(async () => other.focus());
  await act(async () => card().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  await settle();
  expect(named()).toBe("Made-up Cafe");
  expect(document.activeElement).toBe(other);
});

it("stays on a vote button under the card", async () => {
  const names = [...box.querySelectorAll(".plw-swipe button")].map((b) => b.getAttribute("aria-label") ?? b.textContent);
  expect(names.length).toBeGreaterThan(0);
  const first = button(names[0]!);
  await act(async () => { first.focus(); first.click(); });
  await settle();
  expect(named()).toBe("Made-up Cafe");
  expect(document.activeElement).toBe(first);
});

it("an arrow key that is held down is one vote", async () => {
  await arrow("ArrowRight");
  await settle();
  for (let i = 0; i < 3; i++) await act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, repeat: true })));
  await settle();
  expect(named()).toBe("Made-up Cafe");
  expect(api.call).toHaveBeenCalledTimes(1);
});

it("a pitch that comes after the last card does not take the keyboard", async () => {
  for (let i = 0; i < 3; i++) {
    await arrow("ArrowRight");
    await settle();
  }
  expect(box.textContent).toContain("You've voted on every pitch");
  await act(async () => addLater());
  await settle();
  expect(named()).toBe("Made-up Garden");
  expect(document.activeElement).toBe(document.body);
});
