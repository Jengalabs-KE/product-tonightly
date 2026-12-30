// @vitest-environment jsdom
// The buttons of the night page: their order, which one is filled, their places before and after the marks are
// read, and where the keyboard goes after a tap. The page itself, on a made-up plan. Sizes: e2e/specs/night-view.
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
const down: Client = { call: () => Promise.reject(new ApiCallError(0, "network", "x")) } as unknown as Client;
/** Opens the page anew with no connection. */
async function offline(api: Client = down) {
  act(() => root.unmount());
  root = createRoot(host);
  session.api = api;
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
  it.each(NIGHT)("%s: the venue's numbers come right after \"I'm home safe\", each once, then the way home, then the card with the place", async (_n, at) => {
    await open(at);
    const names = buttons();
    const home = names.indexOf("I'm home safe");
    expect(names.slice(home + 1, home + 3)).toEqual(["Call the venue", "Message the venue"]);
    expect(names.filter((n) => n === "Call the venue" || n === "Message the venue")).toHaveLength(2);
    expect(isBefore(find("Message the venue"), heading("Going home"))).toBe(true);
    expect(isBefore(find("Send on WhatsApp"), host.querySelector('[data-testid="night-card"]'))).toBe(true);
  });
  it("the same with no connection, from the saved copy", async () => {
    await open(START + HOUR);
    await offline();
    expect(places().map(label).slice(0, 2)).toEqual(["No connection. This is the copy saved on this browser. Saved 1 min ago. Connect to tell your crew.", "Call the venueMessage the venueDirections"]);
    expect(isBefore(find("Message the venue"), heading("Going home"))).toBe(true);
  });
  it("one still on the way while a friend is there: the way there stands by the venue's numbers", async () => {
    await open(START - HOUR / 2, { world: { status: "happened" } });
    expect([...places()[2]!.children].map(label)).toEqual(["Call the venue", "Message the venue", "Leave now: directions"]);
    expect(all().filter((b) => /directions/i.test(label(b)))).toHaveLength(1);
  });
  it("at 6am Square up is first", async () => {
    await open(MORNING);
    expect(buttons()[0]).toBe("Square up");
    expect(filled()).toEqual(["Square up"]);
    expect(find("I'm home safe")).toBeDefined();
  });
});

describe("the places are the same before and after the marks are read", () => {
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
    expect([...places()[2]!.children].map(label)).toEqual(["Call the venue", "Message the venue", "Directions"]);
    // The room for "Ask the crew" is kept: out of sight, not read out, and not to be tapped.
    const room = places()[3]!;
    expect(room.className).toBe("nt-room");
    const kept = [...room.querySelectorAll("button")];
    expect(kept.map((b) => b.disabled)).toEqual([true]);
    expect(kept[0]!.closest<HTMLElement>('[aria-hidden="true"]')!.style.visibility).toBe("hidden");
    act(() => root.unmount());
    root = createRoot(host);

    await open(at, o);
    const late = places();
    expect(late).toHaveLength(early.length);
    expect([...late[2]!.children].map(label)).toEqual(["Call the venue", "Message the venue", "Directions"]);
    expect(late[3]!.className).toBe("nt-room");
    expect(late[3]!.querySelectorAll("button")).toHaveLength(1); // seen or kept, the same room
    // In the second place: "I'm home safe", or the line that says it went. Never another button.
    expect(label(late[1]!)).toBe(o?.home?.includes(ME) ? "You're home. Your crew can see it." : "I'm home safe");
  });
  it("every place that can change what it holds has a height of its own", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../_night/night.css"), "utf8");
    expect(css).toMatch(/\.nt-first \{[^}]*min-height: 3\.25rem/);
    expect(css).toMatch(/\.nt-room > \* \{ grid-area: 1 \/ 1; \}/);
  });
});

describe("one look at who is there that failed", () => {
  it.each(NIGHT)("%s: nothing that can be tapped comes before what is used to get home", async (_n, at) => {
    let bad = false;
    await open(at, { through: (name, send) => (name === "getNight" && bad ? Promise.reject(new ApiCallError(503, "unavailable", "x")) : send()) });
    const [before, box] = [buttons(), places().length];
    bad = true;
    await act(async () => { vi.advanceTimersByTime(15_000); });
    await settle();
    // Only its own button is new, and it is the last on the page.
    expect(buttons()).toEqual([...before, "Try again"]);
    expect(places()).toHaveLength(box);
    expect(label(host.querySelector('[data-testid="marks-old"]')!)).toBe("Not up to date: who is here.");
    expect(host.querySelector('[data-testid="marks-error"]')!.textContent).toContain("Can't check who's here right now.");
    bad = false;
    await press("Try again");
    expect(buttons()).toEqual(before);
  });
});

describe("a tap that did not go", () => {
  const no = (what: string) => ({ through: (name: string, send: () => Promise<unknown>) => (name === what ? Promise.reject(new ApiCallError(503, "unavailable", "x")) : send()) });
  const said = (el: Element | undefined) => el?.textContent ?? "";
  it("says so right under \"I'm home safe\"", async () => {
    await open(START + HOUR, no("nightHomeSafe"));
    await press("I'm home safe");
    const at = places().findIndex((x) => label(x) === "I'm home safe");
    expect(said(places()[at + 1])).toContain("That didn't work on our side.");
  });
  it("and for \"Ask the crew\" right under that button", async () => {
    await open(END + HOUR, no("nightAskHomeSafe"));
    await press("Ask the crew: home safe?");
    const at = places().findIndex((x) => x.className === "nt-room");
    expect(said(places()[at + 1])).toContain("That didn't work on our side.");
    expect(places().filter((x) => said(x).includes("That didn't work"))).toHaveLength(1);
  });
});

describe("opened with no connection", () => {
  /** A client whose connection comes and goes. */
  const line = () => {
    const real = makeWorld({ now: () => Date.now(), status: "locked" }).api(ME);
    const o = { up: false, error: new ApiCallError(0, "network", "x"), asked: 0, api: null as unknown as Client };
    o.api = { call: (name: never, req: never) => { if (name === ("getPlan" as string)) o.asked++; return o.up ? real.call(name, req) : Promise.reject(o.error); } } as unknown as Client;
    return o;
  };
  const later = async (what: () => void) => { await act(async () => what()); await settle(); };
  const ways: Array<[string, () => void]> = [
    ["the connection returns", () => window.dispatchEvent(new Event("online"))],
    ["the page is looked at again", () => document.dispatchEvent(new Event("visibilitychange"))],
    ["15 seconds have passed", () => vi.advanceTimersByTime(15_000)],
  ];
  it.each(ways)("\"I'm home safe\" is back when %s, from the saved copy", async (_n, what) => {
    await open(END + HOUR);
    const l = line();
    await offline(l.api);
    expect(find("I'm home safe")).toBeUndefined();
    await later(what);
    expect(find("I'm home safe")).toBeUndefined();
    expect(host.textContent).toContain("This is the copy saved on this browser.");
    l.up = true;
    await later(what);
    expect(filled()).toEqual(["I'm home safe"]);
    expect(host.textContent).not.toContain("No connection");
    // Live: the plan is not asked for again by this.
    const asked = l.asked;
    await later(what);
    expect(l.asked).toBe(asked);
  });
  it("and with no saved copy", async () => {
    vi.setSystemTime(END + HOUR);
    const l = line();
    await offline(l.api);
    expect(host.textContent).not.toContain("On the night");
    l.up = true;
    await later(ways[2]![1]);
    expect(filled()).toEqual(["I'm home safe"]);
  });
  it("a fault on the server's side does not take the saved copy away", async () => {
    await open(END + HOUR);
    const l = line();
    await offline(l.api);
    l.error = new ApiCallError(503, "unavailable", "x");
    await later(ways[2]![1]);
    expect(find("Call the venue")).toBeDefined();
    expect(host.querySelector('[data-testid="saved-copy"]')!.textContent).toBe("A copy from this browser. Saved 1 min ago.");
  });
  it.each(NIGHT)("%s: no button is filled, and \"Square up\" is there", async (_n, at) => {
    await open(at);
    await offline();
    expect(filled()).toEqual([]);
    expect(find("Square up")).toBeDefined();
  });
  it("from 6am \"Square up\" is filled, as with a connection", async () => {
    await open(MORNING);
    await offline();
    expect(filled()).toEqual(["Square up"]);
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
  it("a table: \"is booked\" on the night, \"was booked\" the day after", async () => {
    const booking = () => host.querySelector('[data-testid="booking-block"]')!.textContent;
    await open(START + HOUR, { world: { status: "booked" } });
    expect(booking()).toContain("The table is booked for 7pm.");
    act(() => root.unmount());
    root = createRoot(host);
    await open(MORNING + 6 * HOUR, { world: { status: "booked" } });
    expect(booking()).toContain("The table was booked for 7pm.");
  });
  it("called off: says so where the place would stand, and never that there was none", async () => {
    await open(START - HOUR, { world: { status: "cancelled" } });
    expect(host.querySelector('[data-testid="night-card"] h2')!.textContent).toBe("Called off");
    expect(host.textContent).not.toMatch(/No place was chosen|Place to be confirmed/);
  });
  it("no connection: the box says why it has no buttons", async () => {
    await open(START + HOUR);
    await offline();
    expect(label(places()[0]!)).toBe("No connection. This is the copy saved on this browser. Saved 1 min ago. Connect to tell your crew.");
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
