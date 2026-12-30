// @vitest-environment jsdom
// "Swipe" on a slow line: a sign that the cards are loading, and then the keyboard goes to the card. All data is
// made up. The view's file is held back until the test lets it through, as a slow line would.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const line = vi.hoisted(() => {
  let open!: () => void;
  return { arrived: new Promise<void>((done) => (open = done)), open: () => open() };
});
vi.mock("./SwipeView", async (original) => {
  await line.arrived;
  return original();
});
vi.mock("../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../session/SessionProvider")>()),
  useSession: () => ({ api: { call: () => Promise.reject(new Error("not asked")) } }),
}));

const { Pitches } = await import("./Pitches");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pitch = (id: string, name: string) => ({ id, status: "active", mine: false, byTilly: false, flags: [], target: { name, category: "food", pricePerHeadMinor: null, currency: "KES", ageLimit: null, checkedAt: null } });
const data = {
  plan: { id: "p", status: "voting", myState: "in", myRole: "member", loop: null, pitchAllowance: { limit: 0, left: 0, used: 0 } },
  pitches: [pitch("a", "Made-up Grill"), pitch("b", "Made-up Cafe")],
  votes: new Map(),
  totals: null,
} as never;

let root: Root;
let box: HTMLElement;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
const tab = (name: string) => [...box.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) => b.textContent === name)!;
/** A tap, or Enter or Space on the tab: the browser focuses it and sends a click. */
const press = (name: string) => act(async () => { tab(name).focus(); tab(name).click(); });
const arrow = (key: string) => act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
const card = () => box.querySelector(".tn-swipe-top");
const loading = () => box.querySelector('[role="progressbar"][aria-label="Loading the cards"]');

beforeEach(async () => {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root.render(<Pitches data={data} onChange={() => undefined} patch={() => undefined} />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

// In this order: the file arrives once, in the first test.
describe('"Swipe" on the plan page', () => {
  it("says that the cards are loading, and then puts the keyboard on the card", async () => {
    await press("Swipe");
    expect(loading()).toBeTruthy();
    expect(card()).toBeNull();
    line.open();
    // The file comes when it comes, also on a busy machine: wait for the card, not for a number of turns.
    await vi.waitFor(async () => { await settle(); expect(card()).toBeTruthy(); }, { timeout: 4000 });
    expect(loading()).toBeNull();
    expect(card()).toBeTruthy();
    expect(document.activeElement).toBe(card());
  });

  it("does not take the keyboard from somebody who has moved on", async () => {
    const other = document.body.appendChild(document.createElement("input"));
    await act(async () => { tab("Swipe").click(); other.focus(); });
    await settle();
    expect(card()).toBeTruthy();
    expect(document.activeElement).toBe(other);
  });

  it("puts the keyboard on the card when the file is there already", async () => {
    await press("Swipe");
    await settle();
    expect(document.activeElement).toBe(card());
  });

  it("leaves the arrow keys on the two tabs: on the card they vote", async () => {
    tab("List").focus();
    await arrow("ArrowRight");
    await settle();
    expect(card()).toBeTruthy();
    expect(document.activeElement).toBe(tab("Swipe"));
    await arrow("ArrowLeft");
    expect(document.activeElement).toBe(tab("List"));
  });
});
