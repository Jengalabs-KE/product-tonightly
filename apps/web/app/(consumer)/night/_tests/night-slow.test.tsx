// @vitest-environment jsdom
// The night page on a weak line: an answer that is slow, one that fails, and the place alone that fails. Then the buttons
// that tell the crew something, which take no press meant for what stood there before. Made-up people and places.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCallError, type Client } from "@tonightly/contracts";
import { END, ME, PLAN, START, WANJIRU, makeWorld } from "./world";

const session = vi.hoisted(() => ({ api: null as unknown }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ api: session.api, state: { status: "signed-in", me: { id: "7d4e79da-7d92-406c-b496-ccbc7378f047" } } }) }));

const { NightPage } = await import("../_night/NightPage");
const { readSavedCard, saveCard } = await import("../_night/savedCard");
const { STILL_MS, heldUntil, left } = await import("../_night/steady");

const HOUR = 3600_000;
let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"] });
  localStorage.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
/** Time goes by, and everything that has come is drawn. */
const pass = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); for (let i = 0; i < 5; i++) await vi.advanceTimersByTimeAsync(0); });

type Name = "getPlan" | "getPlace" | "getNight" | "nightHomeSafe" | "getResult";
/** A line: what each question gets. "ok" (the default), a failure, or no answer until `answer`. */
function line(world: Parameters<typeof makeWorld>[0] = {}) {
  const real = makeWorld({ now: () => Date.now(), status: "locked", ...world }).api(ME);
  const l = { how: {} as Partial<Record<Name, "ok" | "slow" | ApiCallError>>, asked: {} as Partial<Record<Name, number>>, answer: {} as Partial<Record<Name, () => void>>, api: null as unknown as Client };
  l.api = { call: (name: Name, req: never) => {
    l.asked[name] = (l.asked[name] ?? 0) + 1;
    const how = l.how[name] ?? "ok";
    if (how === "slow") return new Promise((r, x) => { l.answer[name] = () => { real.call(name as never, req).then(r, x); }; });
    return how === "ok" ? real.call(name as never, req) : Promise.reject(how);
  } } as unknown as Client;
  return l;
}
const failed = new ApiCallError(503, "unavailable", "x");
const offline = new ApiCallError(0, "network", "x");
async function show(l: ReturnType<typeof line>) {
  act(() => root.unmount());
  root = createRoot(host);
  session.api = l.api;
  act(() => root.render(<NightPage planId={PLAN} />));
  await pass();
}
/** A first visit, with everything answered: this browser keeps a copy from then on. */
async function visit(at: number) {
  vi.setSystemTime(at);
  await show(line());
}
const label = (el: Element) => { const c = el.cloneNode(true) as Element; c.querySelectorAll(".tn-sr").forEach((x) => x.remove()); return c.textContent!.replace(/\s+/g, " ").trim(); };
const all = () => [...host.querySelectorAll<HTMLElement>("a, button")].filter((x) => !x.closest('[aria-hidden="true"]'));
const find = (name: string) => all().find((b) => label(b) === name);
const buttons = () => all().filter((b) => b.classList.contains("tn-btn")).map(label);
const row = () => [...host.querySelector('[data-testid="venue-numbers"]')!.children].map(label);
const kept = () => readSavedCard(ME, PLAN)!.card.venue!;
const NUMBERS = ["Call the venue", "Message the venue", "Directions"];
const LATE = "The venue's numbers have not come yet. We keep asking.";

describe("the place alone fails", () => {
  it.each([["started", START + HOUR], ["1am", END + 3 * HOUR], ["the day before", START - 24 * HOUR]])("%s: the numbers of an earlier look stay, on the page and in the copy, and the place is asked for again", async (_n, at) => {
    await visit(at);
    const [before, numbers] = [buttons(), kept()];
    expect(numbers.phone).toBeTruthy();
    const l = line();
    l.how.getPlace = failed;
    await show(l);
    expect(buttons()).toEqual(before);
    expect(kept()).toEqual(numbers);
    expect(l.asked.getPlace).toBe(1);
    await pass(15_000);
    expect(l.asked.getPlace).toBe(2);
    l.how.getPlace = "ok";
    await pass(15_000);
    expect(l.asked.getPlace).toBe(3);
    await pass(60_000);
    expect(l.asked.getPlace).toBe(3); // it has come: not asked for again
    expect(l.asked.getPlan).toBe(1);
    expect(kept()).toEqual(numbers);
  });
  it("opened with no connection, and the place fails when it is back", async () => {
    await visit(START + HOUR);
    const l = line();
    l.how.getPlan = offline;
    await show(l);
    expect(row()).toEqual(NUMBERS);
    l.how = { getPlace: failed };
    await pass(15_000);
    expect(host.textContent).not.toContain("No connection");
    expect(row()).toEqual(NUMBERS);
    expect(kept().phone).toBeTruthy();
  });
  it("with no copy: the page says so in the room of the numbers, and they come by themselves", async () => {
    vi.setSystemTime(START + HOUR);
    const l = line();
    l.how.getPlace = failed;
    await show(l);
    expect(find("I'm home safe")).toBeDefined();
    expect(row()).toEqual([LATE, "Directions"]);
    l.how.getPlace = "ok";
    await pass(15_000);
    expect(row()).toEqual(NUMBERS);
    expect(kept().phone).toBeTruthy();
  });
  it("another place was chosen since: the old place's numbers are not shown for it", async () => {
    await visit(START + HOUR);
    const was = readSavedCard(ME, PLAN)!.card;
    saveCard({ ...was, venue: { ...was.venue!, placeId: "00000000-0000-4000-8000-000000000001" } }, Date.now());
    const l = line();
    l.how.getPlace = failed;
    await show(l);
    expect(row()).toEqual([LATE, "Directions"]);
  });
  it("a place that is there no more is not asked for again", async () => {
    vi.setSystemTime(START + HOUR);
    const l = line();
    l.how.getPlace = new ApiCallError(404, "not_found", "x");
    await show(l);
    expect(row()).toEqual(["Directions"]);
    await pass(60_000);
    expect(l.asked.getPlace).toBe(1);
  });
});

describe("a slow answer", () => {
  it("about the place: the page waits 4 seconds for it at most, and takes it when it comes", async () => {
    vi.setSystemTime(START + HOUR);
    const l = line();
    l.how.getPlace = "slow";
    await show(l);
    await pass(4_000);
    expect(find("I'm home safe")).toBeDefined();
    expect(row()).toEqual([LATE, "Directions"]);
    await pass(10_000);
    l.answer.getPlace!();
    await pass();
    expect(row()).toEqual(NUMBERS);
    expect(l.asked.getPlace).toBe(1);
  });
  it.each([["started", START + HOUR], ["1am", END + 3 * HOUR]])("about the plan, %s: the saved copy after a second, marked, with the same buttons as the live page", async (_n, at) => {
    await visit(at);
    const live = buttons();
    const box = () => [...host.querySelector('[data-testid="on-the-night"]')!.children].map((x) => x.className);
    const places = box();
    const l = line();
    l.how.getPlan = "slow";
    await show(l);
    expect(find("I'm home safe")).toBeUndefined();
    await pass(1_000);
    expect(host.querySelector('[data-testid="saved-copy"]')!.textContent).toBe("A copy from this browser. Saved 1 min ago.");
    expect(host.textContent).not.toContain("No connection");
    expect(buttons()).toEqual(live);
    expect(box()).toEqual(places);
    await pass(24_000);
    l.answer.getPlan!();
    await pass();
    expect(host.querySelector('[data-testid="saved-copy"]')).toBeNull();
    expect(buttons()).toEqual(live);
    expect(box()).toEqual(places);
  });
  it("about the plan: \"I'm home safe\" goes from the copy, without waiting for it", async () => {
    await visit(START + HOUR);
    const l = line();
    l.how.getPlan = "slow";
    await show(l);
    await pass(1_000);
    await act(async () => find("I'm home safe")!.click());
    await pass();
    expect(l.asked.nightHomeSafe).toBe(1);
    expect(host.textContent).toContain("You're home. Your crew can see it.");
  });
  it("that turns out to be no connection: the copy says so, and nothing can be sent", async () => {
    await visit(START + HOUR);
    const l = line();
    l.how.getPlan = "slow";
    await show(l);
    await pass(1_000);
    l.how.getPlan = offline;
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await pass();
    expect(host.textContent).toContain("No connection. This is the copy saved on this browser.");
    expect(find("I'm home safe")).toBeUndefined();
    // The first question is answered after all.
    l.answer.getPlan!();
    await pass();
    expect(find("I'm home safe")).toBeDefined();
    expect(host.textContent).not.toContain("No connection");
  });
  it("with no copy: after 10 seconds the page says that it is slow, and it opens by itself", async () => {
    vi.setSystemTime(START + HOUR);
    const l = line();
    l.how.getPlan = "slow";
    await show(l);
    await pass(9_000);
    expect(host.textContent).toContain("Opening your night");
    await pass(1_000);
    expect(host.textContent).toContain("Still opening your night");
    expect(buttons()).toEqual(["Try again"]);
    l.answer.getPlan!();
    await pass();
    expect(find("I'm home safe")).toBeDefined();
  });
});

describe("a failure on the server's side", () => {
  it("the saved copy is there, marked, and \"I'm home safe\" can go", async () => {
    await visit(START + HOUR);
    const live = buttons();
    const l = line();
    l.how.getPlan = failed;
    await show(l);
    expect(host.querySelector('[data-testid="saved-copy"]')!.textContent).toBe("A copy from this browser. Saved 1 min ago.");
    expect(buttons()).toEqual(live);
    await act(async () => find("I'm home safe")!.click());
    await pass();
    expect(host.textContent).toContain("You're home. Your crew can see it.");
    l.how.getPlan = "ok";
    await pass(15_000);
    expect(host.querySelector('[data-testid="saved-copy"]')).toBeNull();
  });
  it("somebody who is not in the plan any more sees no copy, then or later", async () => {
    await visit(START + HOUR);
    const l = line();
    l.how.getPlan = new ApiCallError(404, "not_found", "x");
    await show(l);
    expect(host.textContent).toContain("We can't find that plan");
    expect(readSavedCard(ME, PLAN)).toBeNull();
  });
});

describe("the message to the venue", () => {
  const talk = () => decodeURIComponent(find("Message the venue")!.getAttribute("href")!.split("text=")[1]!);
  it.each([["two days before", START - 48 * HOUR], ["on the day", START - 5 * HOUR], ["started", START + HOUR], ["a minute before the planned end", END - 60_000]])("%s: names the day, and asks to confirm", async (_n, at) => {
    await visit(at);
    expect(talk()).toBe("Hi Saffron Yard, we have a plan with you on Sat 5 Dec. Could you confirm?");
  });
  it.each([["the planned end", END], ["1am", END + 3 * HOUR], ["5:59", END + 8 * HOUR - 60_000]])("%s: names the day, and asks nothing: there is nothing left to confirm", async (_n, at) => {
    await visit(at);
    expect(talk()).toBe("Hi Saffron Yard, we have a plan with you on Sat 5 Dec.");
  });
});

describe("one way there beside the venue's numbers", () => {
  it.each([["started", START + HOUR], ["1am", END + 3 * HOUR]])("%s", async (_n, at) => {
    await visit(at);
    expect(row()).toEqual(NUMBERS);
    expect(buttons().filter((b) => /directions|google maps/i.test(b))).toEqual(["Directions"]);
  });
  it("before the start the numbers are in the card with the place, once, right under \"Directions\"", async () => {
    await visit(START - 5 * HOUR);
    expect(buttons().slice(0, 3)).toEqual(["Directions", "Call the venue", "Message the venue"]);
    expect(host.querySelector('[data-testid="night-card"]')!.contains(find("Call the venue")!)).toBe(true);
    expect(buttons().filter((b) => b === "Call the venue")).toHaveLength(1);
  });
  it("not to a place that is shut", async () => {
    vi.setSystemTime(START + HOUR);
    await show(line({ placeStatus: "closed_permanently" }));
    expect(row()).toEqual(NUMBERS.slice(0, 2));
  });
});

describe("a button that tells the crew something", () => {
  const spot = (id: unknown, y: number, h = 40) => ({ id, x: 0, y, w: 100, h });
  it("the rule: held for the rest of the second since another button stood there, not for its own old place", () => {
    const past = left([spot("a", 0), spot("home", 100), spot("b", 200)], [spot("a", 0), spot("home", 210)], 5_000);
    expect(past.map((p) => [p.spot.id, p.until])).toEqual([["home", 5_000 + STILL_MS], ["b", 5_000 + STILL_MS]]);
    expect(heldUntil(spot("home", 210), past)).toBe(5_000 + STILL_MS);
    expect(heldUntil(spot("home", 110), past)).toBe(0);
    expect(heldUntil(spot("home", 300), past)).toBe(0);
  });

  /** Everything is 100 wide and 40 high, one under the other in the order of the page. */
  const lay = () => vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return { x: 0, y: all().indexOf(this) * 40, width: 100, height: 40 } as DOMRect;
  });
  const press = (el: HTMLElement, detail = 1) => act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail })); });

  it("comes to stand where another one was: it is drawn pale and takes no press; the keyboard is not held", async () => {
    lay();
    vi.setSystemTime(START - HOUR / 2);
    let there = false;
    const world = makeWorld({ now: () => Date.now(), status: "locked" });
    const real = world.api(ME);
    let sent = 0;
    session.api = { call: async (name: string, req: never) => {
      if (name === "nightHomeSafe") sent++;
      if (name === "getNight" && there) await world.api(WANJIRU).call("nightHere", { params: { planId: PLAN } });
      return real.call(name as never, req);
    } };
    act(() => root.render(<NightPage planId={PLAN} />));
    await pass(2_000);
    expect(find("I'm home safe")).toBeUndefined();
    there = true;
    // A friend is there: the night is on, and the page takes its other order.
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await pass();
    const home = find("I'm home safe")!;
    expect(home.hasAttribute("data-hold")).toBe(true);
    await press(home);
    await pass();
    expect(sent).toBe(0);
    // Not by place, so not held: the keyboard.
    await press(home, 0);
    await pass();
    expect(sent).toBe(1);
  });
  it("is free again after the second", async () => {
    lay();
    vi.setSystemTime(START - HOUR / 2);
    const world = makeWorld({ now: () => Date.now(), status: "locked" });
    session.api = world.api(ME);
    act(() => root.render(<NightPage planId={PLAN} />));
    await pass(2_000);
    await world.api(WANJIRU).call("nightHere", { params: { planId: PLAN } });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await pass();
    expect(find("I'm home safe")!.hasAttribute("data-hold")).toBe(true);
    await pass(STILL_MS);
    expect(find("I'm home safe")!.hasAttribute("data-hold")).toBe(false);
    await press(find("I'm home safe")!);
    await pass();
    expect(host.textContent).toContain("You're home. Your crew can see it.");
  });
});
