// @vitest-environment jsdom
/** The guest page after the closing time, after the night, and on a slow line. All data is made up. */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GuestIDecide } from "@tonightly/contracts";

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(""), usePathname: () => "/p/FRIDINNER" };
});
const { GuestApp } = await import("../_components/guest/GuestApp");
const { IDecideGuest } = await import("../_components/guest/IDecideGuest");
const { GuestSquareUpPanel } = await import("../_components/guest/SquareUp");
const { Nudge } = await import("../_components/guest/Parts");
const { closesLine } = await import("../_lib/guest/present");
// Loaded on the page only for someone signed in; read once here so a test does not wait for the file.
await import("../_components/guest/AlreadyOnPlan");
type Card = Parameters<typeof GuestApp>[0]["initial"];
type AskCard = Parameters<typeof IDecideGuest>[0]["initial"];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CODE = "FRIDINNER";
const PLAN = "11111111-1111-4111-8111-111111111111";
const option = (pitchId: string, name: string) => ({ pitchId, name, meta: null, photoUrl: null, counts: null, mine: null, picked: false });
const card = (over: Partial<Card> = {}): Card => ({
  planId: PLAN, status: "voting", mode: "open", shape: "pick_place", title: "Dinner", area: "Westlands", date: "2030-12-25", window: null, cutoff: null, organiser: "Nia", inCount: 2,
  options: [option("p1", "Mlima Rooftop"), option("p2", "Pepper Court")], winner: null, you: null, names: null, plusGuests: 0, ...over,
});
const winner = { pitchId: "p1", name: "Mlima Rooftop", meta: null, photoUrl: null, why: null };
const happened = card({ status: "happened", winner, you: { firstName: "Amani", state: "in" }, names: ["Amani", "Nia"] });
const facts = (over: Partial<GuestIDecide> = {}): GuestIDecide => ({
  phase: "on", rev: 1, place: { name: "Mlima Rooftop", area: "Westlands", kind: "place" }, start: "2030-12-25T16:00:00Z", end: "2030-12-25T19:00:00Z", timeZone: "Africa/Nairobi",
  timeFixed: false, wallpaper: "night-dinner", inCount: 3, inBeforeChange: 0, changed: null, askAgain: false, full: false, mySuggestion: null, ...over,
});
const ask = (f: Partial<GuestIDecide> = {}): AskCard => ({ ...card({ status: "locked", options: [], you: { firstName: "Amani", state: "in" } }), iDecide: facts(f) }) as AskCard;
const bill = {
  id: "s1", planId: PLAN, mode: "even" as const, status: "open" as const, currency: "KES" as const, payTo: { kind: "mpesa" as const, number: "+254700000001" }, venueName: "Test Kitchen One",
  billShillings: 3000, tipShillings: 0, totalShillings: 3000, postedAt: null, createdAt: "2030-12-25T20:00:00.000Z",
  lines: [{ you: true, guest: true, name: "Amani", due: 1500, share: 1500, state: "owed" as const, paidIn: null }],
};

let root: Root;
let box: HTMLElement;
let member = false;
const mount = async (node: ReactElement) => { await act(async () => root.render(node)); };
const waitFor = (f: () => void) => act(() => vi.waitFor(f));
const text = () => box.textContent ?? "";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  localStorage.clear();
  member = false;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://web.test").pathname;
    if (path.endsWith("/square-up")) return Response.json({ squareUp: bill });
    if (path === `/plans/${PLAN}`) return member ? Response.json({ plan: { id: PLAN, myState: "in" } }) : Response.json({ error: { code: "not_found", message: "No such Plan." } }, { status: 404 });
    if (path === "/guest-api/join") return Response.json({ card: card({ you: { firstName: "Guest", state: "in" } }) });
    if (init?.method === "PUT") return Response.json({ error: { code: "conflict", message: "That place can't take a vote now." } }, { status: 409 });
    return Response.json({ card: card() });
  }));
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("voting time is up (Nb)", () => {
  const past = "2020-01-01T15:00:00Z";
  it("names no closing time that has passed", () => {
    expect(closesLine({ cutoff: past })).toBeNull();
    expect(closesLine({ cutoff: "2030-01-01T15:00:00Z" })).toContain("Picks close");
  });
  it.each(["open", "simple"] as const)("%s vote: says no place can win yet", async (mode) => {
    await mount(<GuestApp code={CODE} initial={card({ mode, cutoff: past, timeUpNoWinner: true })} />);
    expect(text()).toContain("Voting time is up, no place can win yet.");
    expect(text()).not.toContain("Picks close");
    expect(text()).not.toContain("Your votes save as you go");
    expect(text()).not.toContain("that's your pick");
  });
});

describe("after the night (p5m9)", () => {
  it("says who came, and nothing about plans changing", async () => {
    vi.setSystemTime(new Date("2030-12-26T12:00:00Z"));
    await mount(<GuestApp code={CODE} initial={happened} />);
    expect(text()).toContain("Who came");
    expect(text()).not.toContain("Who's coming");
    expect(text()).not.toContain("if your plans change");
    expect(text()).toContain("Answers are closed.");
  });
});

describe("a vote that did not save (p5m11)", () => {
  it("says so inside that place's row", async () => {
    await mount(<GuestApp code={CODE} initial={card({ you: { firstName: "Guest", state: "in" } })} />);
    await act(async () => box.querySelector<HTMLButtonElement>('[aria-label="In on Mlima Rooftop"]')!.click());
    await waitFor(() => expect(text()).toContain("Your vote for Mlima Rooftop didn't save."));
    const row = [...box.querySelectorAll("li")].find((li) => li.textContent?.includes("Mlima Rooftop"))!;
    expect(row.textContent).toContain("didn't save");
    expect(box.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });
});

describe("someone already on the plan (p5m3)", () => {
  const signIn = () => localStorage.setItem("tn.session.v1", JSON.stringify({
    accessToken: "made-up", refreshToken: "made-up-refresh", expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
    user: { id: "u-made-up", kind: "member", firstName: "Zuri", deleteAt: null },
  }));
  it("is told so, with a link, and is not asked if they are coming", async () => {
    signIn();
    member = true;
    await mount(<GuestApp code={CODE} initial={card()} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(text()).toContain("You're on this plan");
    expect(box.querySelector(`a[href="/plans/${PLAN}"]`)).toBeTruthy();
    expect(text()).not.toContain("Are you coming?");
    expect(text()).not.toContain("your answer counts as you");
  });
  it("someone who is not on it is still asked", async () => {
    signIn();
    await mount(<GuestApp code={CODE} initial={card()} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(text()).toContain("Are you coming?");
    expect(text()).not.toContain("You're on this plan");
  });
});

describe("the bill (p5m6, p5m5)", () => {
  it("comes before the extras, not last", async () => {
    await mount(<GuestApp code={CODE} initial={card({ status: "locked", winner, you: { firstName: "Amani", state: "in" }, names: ["Amani", "Nia"] })} />);
    await waitFor(() => expect(box.querySelector('[data-testid="guest-square-up"]')).toBeTruthy());
    const at = (id: string) => box.innerHTML.indexOf(`data-testid="${id}"`);
    expect(at("guest-square-up")).toBeLessThan(at("coming"));
    expect(at("guest-square-up")).toBeLessThan(at("who-in"));
  });
  it("has copy buttons for the number and the amount", () => {
    const html = renderToStaticMarkup(<GuestSquareUpPanel squareUp={bill} sure={null} busy={false} error={null} onSure={() => undefined} onPaid={() => undefined} />);
    expect(html).toContain("Copy number");
    expect(html).toContain("Copy amount");
  });
});

describe("no app yet (p5m15)", () => {
  it("offers to plan a night, not to get an app", async () => {
    await mount(<Nudge planId="nudge-1" />);
    expect(text()).toContain("Plan your own night");
    expect(text()).not.toContain("Get the app");
  });
  it("offers the app once there is a link to it", async () => {
    vi.stubEnv("NEXT_PUBLIC_GET_APP_URL", "https://app.example/get");
    await mount(<Nudge planId="nudge-2" />);
    expect(box.querySelector('a[href="https://app.example/get"]')?.textContent).toBe("Get the app");
  });
});

describe("an I decide plan that is on (p5m14)", () => {
  const where = { address: "1 Made Up Road", lat: -1.29, lng: 36.79 };
  it("gives the address and directions", async () => {
    await mount(<IDecideGuest code={CODE} initial={ask({ where })} />);
    expect(text()).toContain("1 Made Up Road");
    expect(box.querySelector('a[href="https://www.google.com/maps/dir/?api=1&destination=-1.290000,36.790000"]')?.textContent).toBe("Directions");
  });
  it("gives neither when the server sends no place", async () => {
    await mount(<IDecideGuest code={CODE} initial={ask()} />);
    expect(box.querySelector('a[href*="google.com/maps"]')).toBeNull();
  });
});

describe("a slow line (p5m13)", () => {
  it.each([
    ["the vote page", <GuestApp key="v" code={CODE} initial={card()} />],
    ["the I decide page", <IDecideGuest key="i" code={CODE} initial={ask()} />],
  ])("%s: buttons on the first server page are not ready, and are once it has loaded", async (_name, page) => {
    expect(renderToStaticMarkup(page)).toContain('<fieldset class="pg-ready" disabled=""');
    await mount(page);
    expect(box.querySelector<HTMLFieldSetElement>("fieldset.pg-ready")!.disabled).toBe(false);
  });
});
