// @vitest-environment jsdom
// The buttons of the night page: their order, which one is filled, that they keep their places while the rest
// loads, and where the keyboard goes after a tap. The page itself, on a made-up plan. Sizes: e2e/specs/night-view.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCallError, type Client } from "@tonightly/contracts";
import { END, ME, OTIENO, PLAN, START, WANJIRU, makeWorld } from "./world";

const session = vi.hoisted(() => ({ api: null as unknown }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ api: session.api, state: { status: "signed-in", me: { id: "7d4e79da-7d92-406c-b496-ccbc7378f047" } } }) }));

const { NightPage } = await import("../_night/NightPage");
const { sharePlanMessage } = await import("../_night/links");
const { loadNight } = await import("../_night/load");

const HOUR = 3600_000;
const MORNING = Date.parse("2026-12-06T06:00:00+03:00");
/** While the night is on for everybody: from its start until 6am. */
const NIGHT = [["started", START + HOUR], ["the planned end has passed", END], ["1am", END + 3 * HOUR], ["5:59", MORNING - 60_000]] as const;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  localStorage.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const settle = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); });
/** Opens the page. `slow`: the answer on who is here never comes. */
async function open(at: number, o: { world?: Parameters<typeof makeWorld>[0]; here?: string[]; home?: string[]; slow?: boolean; through?: (name: string, send: () => Promise<unknown>) => Promise<unknown> } = {}) {
  vi.setSystemTime(at);
  const world = makeWorld({ now: () => Date.now(), status: "locked", ...o.world });
  for (const id of o.here ?? []) await world.api(id).call("nightHere", { params: { planId: PLAN } });
  for (const id of o.home ?? []) await world.api(id).call("nightHomeSafe", { params: { planId: PLAN } });
  const real = world.api(ME);
  const through = o.slow ? (name: string, send: () => Promise<unknown>) => (name === "getNight" ? new Promise(() => undefined) : send()) : o.through;
  session.api = through ? ({ call: (name: never, req: never) => through(name, () => real.call(name, req)) } as unknown as Client) : real;
  act(() => root.render(<NightPage planId={PLAN} />));
  await settle();
}
const label = (el: Element) => { const c = el.cloneNode(true) as Element; c.querySelectorAll(".tn-sr").forEach((x) => x.remove()); return c.textContent!.replace(/\s+/g, " ").trim(); };
const shown = (el: Element) => !el.closest('[aria-hidden="true"]');
const all = () => [...host.querySelectorAll("a, button")].filter(shown);
const find = (name: string) => all().find((b) => label(b) === name);
const kit = (el: Element) => el.classList.contains("tn-btn");
const filled = () => all().filter((b) => kit(b) && !/tn-btn-(secondary|ghost|danger)/.test(b.className)).map(label);
const buttons = () => all().filter(kit).map(label);
const press = async (name: string) => { const b = find(name) as HTMLElement; b.focus(); await act(async () => b.click()); await settle(); };
/** What stands in the box "On the night", place by place. */
const places = () => [...host.querySelector('[data-testid="on-the-night"]')!.children];
const folded = (el: Element) => !!el.closest("details");
const isBefore = (a: Element | null | undefined, b: Element | null | undefined) => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const heading = (text: string) => [...host.querySelectorAll("h2")].find((h) => h.textContent === text);

describe("which button is filled, and in what order", () => {
  it("started: \"We're here\" is filled, \"I'm home safe\" is the very next one, as large, and not folded", async () => {
    await open(START + HOUR, { here: [WANJIRU] });
    expect(filled()).toEqual(["We're here"]);
    expect(buttons().slice(0, 2)).toEqual(["We're here", "I'm home safe"]);
    const [here, home] = [find("We're here")!, find("I'm home safe")!];
    expect(folded(home)).toBe(false);
    expect((home as HTMLButtonElement).disabled).toBe(false);
    expect(home.className.replace("tn-btn-secondary", "").split(/\s+/).filter(Boolean).sort()).toEqual(here.className.replace("tn-btn-primary", "").split(/\s+/).filter(Boolean).sort());
  });

  it("once you have said \"We're here\": \"I'm home safe\" is filled, and the first button", async () => {
    await open(START + HOUR, { here: [ME] });
    expect(filled()).toEqual(["I'm home safe"]);
    expect(buttons()[0]).toBe("I'm home safe");
    expect(find("We're here")).toBeUndefined();
  });

  it.each(NIGHT.slice(1))("%s: \"I'm home safe\" is filled and first, whether you said \"We're here\" or not", async (_n, at) => {
    for (const here of [[], [ME], [WANJIRU]]) {
      await open(at, { here });
      expect(filled()).toEqual(["I'm home safe"]);
      expect(buttons()[0]).toBe("I'm home safe");
      act(() => root.unmount());
      root = createRoot(host);
    }
  });

  it("before the start with a friend there: \"We're here\" is filled, and the way there is still one tap", async () => {
    await open(START - HOUR / 2, { world: { status: "happened" } });
    expect(filled()).toEqual(["We're here"]);
    expect(folded(all().find((b) => /directions$/i.test(label(b)))!)).toBe(false);
  });
});

describe("until 6am, the venue and the way home come before \"Afterwards\"", () => {
  it.each(NIGHT)("%s", async (_n, at) => {
    await open(at);
    for (const name of ["Call the venue", "Message the venue"]) {
      expect(folded(find(name)!), name).toBe(false);
      expect(isBefore(find(name), heading("Afterwards")), name).toBe(true);
    }
    expect(isBefore(heading("Going home"), heading("Afterwards"))).toBe(true);
    expect(find("Send on WhatsApp")).toBeDefined();
  });
  it("at 6am Square up is first", async () => {
    await open(MORNING);
    expect(buttons()[0]).toBe("Square up");
    expect(filled()).toEqual(["Square up"]);
    expect(find("I'm home safe")).toBeDefined();
  });
});

describe("a slow line: nothing that loads later takes the place of a button", () => {
  const cases: Array<[string, number, Parameters<typeof open>[1]]> = [
    ["nobody there yet", START + HOUR, {}],
    ["you are there", START + HOUR, { here: [ME] }],
    ["you are home", START + HOUR, { here: [ME], home: [ME] }],
    ["everybody else is home", START + HOUR, { here: [ME], home: [WANJIRU, OTIENO] }],
    ["1am", END + 3 * HOUR, { here: [WANJIRU], home: [OTIENO] }],
    ["1am, you are home", END + 3 * HOUR, { home: [ME] }],
  ];
  it.each(cases)("%s", async (_n, at, o) => {
    await open(at, { ...o, slow: true });
    const early = places().map((x) => x.className);
    expect(label(places()[1]!)).toBe("I'm home safe");
    // The room for "Ask the crew" is kept: out of sight, not read out, and not to be tapped.
    const room = places()[2]!;
    expect(room.className).toBe("nt-room");
    const kept = [...room.querySelectorAll("button")];
    expect(kept.map((b) => b.disabled)).toEqual([true]);
    expect(kept[0]!.closest<HTMLElement>('[aria-hidden="true"]')!.style.visibility).toBe("hidden");
    act(() => root.unmount());
    root = createRoot(host);

    await open(at, o);
    const late = places();
    expect(late).toHaveLength(early.length);
    expect(late[2]!.className).toBe("nt-room");
    expect(late[2]!.querySelectorAll("button")).toHaveLength(1); // seen or kept, the same room
    // In the second place: "I'm home safe", or the line that says it went. Never another button.
    expect(label(late[1]!)).toBe(o?.home?.includes(ME) ? "You're home. Your crew can see it." : "I'm home safe");
  });
  it("every place that can change what it holds has a height of its own", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../_night/night.css"), "utf8");
    expect(css).toMatch(/\.nt-first \{[^}]*min-height: 3\.25rem/);
    expect(css).toMatch(/\.nt-room > \* \{ grid-area: 1 \/ 1; \}/);
  });
});

describe("the keyboard, after a tap", () => {
  const at = () => (document.activeElement as HTMLElement).textContent;
  it("goes to the line that says it went", async () => {
    await open(START + HOUR);
    await press("We're here");
    expect(at()).toBe("You're here. Your crew can see it.");
    await press("I'm home safe");
    expect(at()).toBe("You're home. Your crew can see it.");
    await press("Ask the crew: home safe?");
    expect(at()).toMatch(/^Sent to 2 friends/);
  });
  it("stays on the button when it did not go, and is left alone when it has moved on", async () => {
    // The same client throughout; only what it answers to "I'm home safe" changes.
    let homeSafe: (send: () => Promise<unknown>) => Promise<unknown> = () => Promise.reject(new ApiCallError(503, "unavailable", "x"));
    let answer!: () => void;
    await open(START + HOUR, { through: (name, send) => (name === "nightHomeSafe" ? homeSafe(send) : send()) });
    await press("I'm home safe");
    expect(at()).toContain("I'm home safe");
    homeSafe = (send) => new Promise((r) => { answer = () => r(send()); });
    await press("I'm home safe");
    (find("Call the venue") as HTMLElement).focus();
    await act(async () => answer());
    await settle();
    expect(at()).toContain("Call the venue");
  });
});

describe("words", () => {
  it("called off: says so where the place would stand, and never that there was none", async () => {
    await open(START - HOUR, { world: { status: "cancelled" } });
    expect(host.querySelector('[data-testid="night-card"] h2')!.textContent).toBe("Called off");
    expect(host.textContent).not.toMatch(/No place was chosen|Place to be confirmed/);
  });
  it("no connection: the box says why it has no buttons", async () => {
    await open(START + HOUR);
    act(() => root.unmount());
    root = createRoot(host);
    session.api = { call: () => Promise.reject(new ApiCallError(0, "network", "x")) };
    act(() => root.render(<NightPage planId={PLAN} />));
    await settle();
    expect(label(places()[0]!)).toBe("Connect to tell your crew.");
    expect(places().flatMap((x) => [...x.querySelectorAll("button")]).filter(shown)).toEqual([]);
  });
  it("\"Share my plan\" does not say where you will be once the night is over", async () => {
    const r = await loadNight(makeWorld({ status: "locked" }).api(ME), PLAN, ME);
    if (r.kind !== "ready") throw new Error(r.kind);
    await open(MORNING - 60_000);
    expect(host.querySelector('[data-testid="share-text"]')!.textContent).toBe(sharePlanMessage(r.card, "Amani"));
    act(() => root.unmount());
    root = createRoot(host);
    await open(MORNING);
    const over = host.querySelector('[data-testid="share-text"]')!.textContent!;
    expect(over).toBe(sharePlanMessage(r.card, "Amani", true));
    expect(over).toContain("Saffron Yard");
    expect(over).not.toMatch(/\bwill\b|I'll|going to|Plan to/i);
  });
});
