// @vitest-environment jsdom
// The night page changes by itself, or after a tap that did not go. In the second after each change every place where a
// button or link stood is pressed, over and over: none of these presses may do something else than what was seen there.
// The places are made up (one thing under the other, each with a height of its own); real ones: e2e/specs/night-steady.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCallError, type Client } from "@tonightly/contracts";
import { END, ME, OTIENO, PLAN, START, WANJIRU, makeWorld } from "./world";

const session = vi.hoisted(() => ({ api: null as unknown }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ api: session.api, state: { status: "signed-in", me: { id: "7d4e79da-7d92-406c-b496-ccbc7378f047" } } }) }));

const { NightPage } = await import("../_night/NightPage");
const { readSavedCard, saveCard } = await import("../_night/savedCard");
const { heldUntil, left } = await import("../_night/steady");

const HOUR = 3600_000;
const MORNING = Date.parse("2026-12-06T06:00:00+03:00");
const PRESSED = "a, button, summary, input, label";
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });
  localStorage.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) { const [x, y, w, h] = lay().get(this) ?? [0, 0, 0, 0]; return new DOMRect(x, y - scrollY, w, h); });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(window, { scrollY: 0 });
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const pass = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); for (let i = 0; i < 5; i++) await vi.advanceTimersByTimeAsync(0); });

/** Where everything stands: in the order of the page, a button 52 high, another link 44, words 20, a notice 60; the places in
 * "On the night" are kept (night.css). */
function lay() {
  const at = new Map<Element, [number, number, number, number]>();
  let y = 0;
  const walk = (el: Element) => {
    if (el.matches('[aria-hidden="true"]')) { if (el.parentElement?.matches(".nt-room")) y += 100; return; } // the room that is kept
    if (el.matches("details:not([open]) > :not(summary)")) return;
    const h = el.matches(PRESSED) ? (el.matches(".tn-btn") ? 52 : 44) : el.matches(".tn-notice, [role=alert]:not(section)") ? 60 : el.matches("p, h1, h2, h3") ? 20 : 0;
    if (!h) { const top = y; for (const c of el.children) walk(c); if (el.matches(".nt-first")) y = Math.max(y, top + 68); return; }
    at.set(el, [0, y, 300, h]);
    y += h + 8;
  };
  walk(host);
  return at;
}
const words = (el: Element) => { const c = el.cloneNode(true) as Element; c.querySelectorAll(".tn-sr").forEach((x) => x.remove()); return c.textContent!.replace(/\s+/g, " ").trim(); };
/** What a press does: the same button before and after a change says and opens the same. */
const does = (el: Element) => (el.matches("a") && !/^https:\/\/wa\.me\/\d/.test(el.getAttribute("href")!) ? el.getAttribute("href")! : words(el));
const seen = () => [...lay()].filter(([el]) => el.matches(PRESSED)).map(([el, [x, y, w, h]]) => ({ el: el as HTMLElement, does: does(el), x, y, w, h }));
const find = (name: string) => seen().find((b) => words(b.el) === name)?.el;

/** One press. True: the page let it through. What it would do is left out. */
function goes(el: HTMLElement): boolean {
  let through = false;
  const stop = (e: Event) => { through = true; e.preventDefault(); e.stopPropagation(); };
  el.addEventListener("click", stop);
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
  el.removeEventListener("click", stop);
  return through;
}
/** Makes the change, then presses for a second. Says each wrong press once, and how many presses there were. */
async function pressAfter(change: () => unknown) {
  const before = seen();
  await change();
  await pass();
  const wrong = new Set<string>();
  let presses = 0;
  let moved = false;
  for (let t = 0; t < 1000; t += 50) {
    const all = seen();
    for (const was of before) for (const part of [0.1, 0.5, 0.9]) {
      const y = was.y + was.h * part;
      const now = all.find((b) => b.y <= y && y < b.y + b.h);
      if (!now) continue;
      presses++;
      if (now.does === was.does) continue;
      moved = true;
      if (goes(now.el)) wrong.add(`${was.does} -> ${now.does}`);
    }
    await pass(50);
  }
  return { wrong: [...wrong], presses, moved };
}

type Name = "getPlan" | "getPlace" | "getNight" | "nightHere" | "nightHomeSafe" | "nightAskHomeSafe";
/** Opens the page at a time. `how`: what a question gets; a promise is waited for. */
async function open(at: number, o: { world?: Parameters<typeof makeWorld>[0]; here?: string[]; home?: string[]; how?: Partial<Record<Name, ApiCallError | Promise<void>>> } = {}) {
  vi.setSystemTime(at);
  const world = makeWorld({ now: () => Date.now(), status: "locked", ...o.world });
  for (const id of o.here ?? []) await world.api(id).call("nightHere", { params: { planId: PLAN } });
  for (const id of o.home ?? []) await world.api(id).call("nightHomeSafe", { params: { planId: PLAN } });
  const how = o.how ?? {};
  session.api = { call: async (name: Name, req: never) => { const h = how[name]; if (h instanceof ApiCallError) throw h; await h; return world.api(ME).call(name as never, req); } } as unknown as Client;
  act(() => root.unmount());
  root = createRoot(host);
  act(() => root.render(<NightPage planId={PLAN} />));
  await pass();
  return { world, how };
}
const failed = new ApiCallError(503, "unavailable", "x");
const offline = new ApiCallError(0, "network", "x");
const look = () => act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
const tap = (name: string) => act(async () => { find(name)!.click(); });
const tick = () => pass(60_000);
const gate = () => { let go!: () => void; const p = new Promise<void>((r) => { go = r; }); return { p, go }; };

type Case = () => Promise<() => unknown>;
/** Each opens the page, waits until it is at rest, and gives the change. */
const CHANGES: Array<[string, Case]> = [
  ["\"I'm home safe\" does not go", async () => { await open(START + HOUR, { how: { nightHomeSafe: failed } }); return () => tap("I'm home safe"); }],
  ["\"We're here\" does not go, started", async () => { await open(START + HOUR, { how: { nightHere: failed } }); return () => tap("We're here"); }],
  ["\"We're here\" does not go, before the start", async () => { await open(START - HOUR / 2, { how: { nightHere: failed } }); return () => tap("We're here"); }],
  ["\"Ask the crew\" does not go", async () => { await open(END + HOUR, { how: { nightAskHomeSafe: failed } }); return () => tap("Ask the crew: home safe?"); }],
  ["it goes at the second try, and the words go", async () => { const n = await open(START + HOUR, { how: { nightHomeSafe: failed } }); await tap("I'm home safe"); await pass(5_000); delete n.how.nightHomeSafe; return () => tap("I'm home safe"); }],
  ["\"We're here\" goes", async () => { await open(START + HOUR); return () => tap("We're here"); }],
  ["the night starts by the clock", async () => { await open(START - 30_000); return tick; }],
  ["two hours before the start", async () => { await open(START - 2 * HOUR - 30_000); return tick; }],
  ["time to leave", async () => { await open(START - 45 * 60_000 - 30_000); return tick; }],
  ["the planned end", async () => { await open(END - 30_000, { here: [ME] }); return tick; }],
  ["6am", async () => { await open(MORNING - 30_000); return tick; }],
  ["a friend arrives early", async () => { const n = await open(START - HOUR / 2); await n.world.api(WANJIRU).call("nightHere", { params: { planId: PLAN } }); return look; }],
  ["everybody else is home", async () => { const n = await open(END + HOUR, { here: [ME] }); for (const id of [WANJIRU, OTIENO]) await n.world.api(id).call("nightHomeSafe", { params: { planId: PLAN } }); return look; }],
  ["a look at who is there fails", async () => { const n = await open(START + HOUR); n.how.getNight = failed; return look; }],
  ["the place comes late", async () => { const n = await open(START + HOUR, { how: { getPlace: failed } }); delete n.how.getPlace; return () => pass(15_000); }],
  ["the connection comes back", async () => { await open(START + HOUR); const n = await open(START + HOUR, { how: { getPlan: offline } }); delete n.how.getPlan; return () => pass(15_000); }],
  ["a slow answer comes", async () => { await open(START + HOUR); const g = gate(); await open(START + HOUR, { how: { getPlan: g.p } }); await pass(1_000); return () => act(async () => { g.go(); }); }],
  ["the answer comes after \"Still opening your night\"", async () => { const g = gate(); await open(START + HOUR, { how: { getPlan: g.p } }); await pass(10_000); return () => act(async () => { g.go(); }); }],
  ["the crew's choice comes, after a copy from before it", async () => { await open(START - HOUR, { world: { status: "voting" } }); const n = await open(START + HOUR, { how: { getPlan: failed } }); delete n.how.getPlan; return () => pass(15_000); }],
];
/** In these a button comes to stand where another one was: without the guard they can't be right. */
const MOVES = /does not go|goes at the second|starts by the clock|planned end|6am|arrives early/;

describe("a press in the second after a change does what was seen there, or nothing", () => {
  it.each(CHANGES)("%s", async (name, make) => {
    const change = await make();
    await pass(3_000);
    expect(seen().length).toBeGreaterThan(0);
    const r = await pressAfter(change);
    expect(r.wrong).toEqual([]);
    if (MOVES.test(name)) { expect(r.moved).toBe(true); expect(r.presses).toBeGreaterThan(200); }
    // The second is over: everything takes a press again.
    await pass(200);
    expect(host.querySelectorAll("[data-hold]")).toHaveLength(0);
    for (const b of seen()) expect(goes(b.el), b.does).toBe(true);
  });
});

describe("what is not held", () => {
  it("what stays where it is: above the words of a tap that did not go nothing is held, below them what lands on another one's place is", async () => {
    await open(START + HOUR, { how: { nightHomeSafe: failed } });
    await pass(3_000);
    await tap("I'm home safe");
    await pass();
    for (const name of ["The plan", "We're here", "I'm home safe"]) expect(find(name)!.hasAttribute("data-hold"), name).toBe(false);
    for (const name of ["Call the venue", "Message the venue", "Directions", "Open Uber"]) expect(find(name)!.hasAttribute("data-hold"), name).toBe(true);
  });
  it("the message to the venue, when only its words change", async () => {
    await open(END - 30_000, { here: [ME] });
    const was = find("Message the venue")!.getAttribute("href");
    await pass(30_000);
    expect(find("Message the venue")!.getAttribute("href")).toBe(was);
    await pass(30_000);
    expect(find("Message the venue")!.getAttribute("href")).not.toBe(was);
    expect(find("Message the venue")!.hasAttribute("data-hold")).toBe(false);
  });
  it("when the person moves the page; when the browser moves it right after a change, what comes to stand elsewhere on the screen is", async () => {
    const move = (y: number) => act(async () => { Object.assign(window, { scrollY: y }); window.dispatchEvent(new Event("scroll")); });
    const held = () => host.querySelectorAll("[data-hold]").length;
    await open(START + HOUR, { how: { nightHomeSafe: failed } });
    await pass(3_000);
    await move(100);
    await look();
    await pass();
    expect(held()).toBe(0);
    await tap("I'm home safe");
    await pass();
    expect(find("Call the venue")!.hasAttribute("data-hold")).toBe(true);
    expect(find("The plan")!.hasAttribute("data-hold")).toBe(false);
    // The words are 68 high with their gap: what is under them is back where it was on the screen, what is above is not.
    await move(168);
    expect(find("Call the venue")!.hasAttribute("data-hold")).toBe(false);
    expect(find("I'm home safe")!.hasAttribute("data-hold")).toBe(true);
    await pass(1_000);
    expect(held()).toBe(0);
  });
  it("the keyboard, and a screen reader, whose press has no size", async () => {
    await open(START + HOUR, { how: { nightHomeSafe: failed } });
    await pass(3_000);
    await tap("I'm home safe");
    await pass();
    const call = find("Call the venue")!;
    expect(goes(call)).toBe(false);
    const press = (detail: number, size?: number) => {
      let through = false;
      call.addEventListener("click", (e) => { through = true; e.preventDefault(); e.stopPropagation(); }, { once: true });
      if (size !== undefined) call.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { bubbles: true }), { width: size, height: size }));
      call.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
      return through;
    };
    expect(press(0)).toBe(true);
    expect(press(1, 0)).toBe(true);
    expect(press(1, 20)).toBe(false);
  });
  it("the rule: its own old place, or a place where nothing stood", () => {
    const at = (id: string, y: number) => ({ id, x: 0, y, w: 100, h: 40 });
    const past = left([at("a", 0), at("b", 50)], [at("a", 10), at("b", 60)], 0);
    expect(heldUntil(at("a", 10), past.filter((p) => p.spot.id === "a"))).toBe(0);
    expect(heldUntil(at("b", 200), past)).toBe(0);
    expect(heldUntil(at("b", 20), past)).toBe(1000);
  });
});

describe("a copy from before the crew chose, while the night is on", () => {
  const before = async () => { await open(START - HOUR, { world: { status: "voting" } }); expect(readSavedCard(ME, PLAN)!.card.status).toBe("voting"); };
  const ways = ["Open Uber", "Open Bolt", "Open Little", "Send on WhatsApp", "Send a text"];
  it.each([["no connection", offline], ["a fault on our side", failed]] as const)("%s: \"Still opening your night\", with the ways home, and it opens by itself", async (_n, why) => {
    await before();
    const n = await open(START + HOUR, { how: { getPlan: why } });
    expect(host.textContent).toContain("Still opening your night");
    expect(host.textContent).not.toContain("still deciding");
    expect(seen().map((b) => words(b.el))).toEqual(["Try again", ...ways]);
    expect(host.querySelector('[data-testid="share-trip-text"]')!.textContent).toContain("Amani here: I'm leaving now and heading home.");
    delete n.how.getPlan;
    await pass(15_000);
    expect(find("I'm home safe")).toBeDefined();
  });
  it("a slow answer: the same after a second", async () => {
    await before();
    const g = gate();
    await open(START + HOUR, { how: { getPlan: g.p } });
    await pass(1_000);
    expect(host.textContent).toContain("Still opening your night");
    expect(find("Open Uber")).toBeDefined();
  });
  it("the night starts while the copy is on the page", async () => {
    await before();
    await open(START - 30_000, { how: { getPlan: offline } });
    expect(host.textContent).toContain("still deciding");
    await tick();
    expect(host.textContent).toContain("Still opening your night");
    expect(host.textContent).not.toContain("still deciding");
  });
  it("before the night, and when the page itself says so, \"still deciding\" stays; a copy with the choice is shown as before", async () => {
    await before();
    await open(START - HOUR, { how: { getPlan: offline } });
    expect(host.textContent).toContain("still deciding");
    await open(START + HOUR, { world: { status: "voting" } });
    expect(host.textContent).toContain("still deciding");
    await open(START + HOUR);
    saveCard(readSavedCard(ME, PLAN)!.card, Date.now());
    await open(START + HOUR, { how: { getPlan: offline } });
    expect(find("Call the venue")).toBeDefined();
  });
});
