// @vitest-environment jsdom
// The plan page during the night: the way to the night is there also when an answer is late, fails, or none comes.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCallError } from "@tonightly/contracts";
import { buildCard } from "../../../../app/(consumer)/night/_night/card";
import { saveCard } from "../../../../app/(consumer)/night/_night/savedCard";
import { PlanHome, preloadPlanParts } from "../PlanHome";
import { makeData, makePitches, makePlace, makePlan, makeResult, ME, NOW, PLAN } from "./world";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLElement.prototype.scrollTo = () => undefined;

const fake = vi.hoisted(() => {
  const answers: Record<string, () => Promise<unknown>> = {};
  return { answers, session: { state: { status: "signed-in", me: { id: "" } }, api: { call: (name: string) => (answers[name] ?? (() => new Promise(() => undefined)))() }, getToken: async () => null } };
});
vi.mock("../../session/SessionProvider", async (original) => ({ ...(await original<typeof import("../../session/SessionProvider")>()), useSession: () => fake.session }));

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const NIGHT = "2026-12-05T23:00:00+03:00";
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); });
const again = async () => { await act(async () => document.dispatchEvent(new Event("visibilitychange"))); await settle(); };
let root: Root;
let box: HTMLElement;
async function open(more: Record<string, () => Promise<unknown>> = {}) {
  const d = makeData({ as: ME, planOver: { status: "locked", deadline: null, agreedWindow: makePlan().proposedWindow } });
  Object.assign(fake.answers, {
    getPlan: async () => ({ plan: d.plan }), listPitches: async () => ({ pitches: d.pitches }), myVotes: async () => ({ votes: [] }),
    planTotals: async () => ({ totals: d.totals }), getResult: async () => ({ result: makeResult() }), getPlace: async () => ({ place: makePlace() }), ...more,
  });
  await act(async () => root.render(<PlanHome planId={PLAN} />));
  await settle();
}
const words = (b: Element) => b.textContent!.replace(/ ?\(opens in a new tab\)/, "");
const links = () => [...box.querySelectorAll("a.btn")];
const link = (name: string) => links().find((b) => words(b) === name);
const filled = () => [...box.querySelectorAll(".btn")].filter((b) => !b.matches(".tinted, .plain")).map(words);
const no = () => Promise.reject(new ApiCallError(503, "unavailable", "x"));

beforeEach(async () => {
  await preloadPlanParts();
  vi.useFakeTimers({ toFake: ["Date"] });
  for (const k of Object.keys(fake.answers)) delete fake.answers[k];
  localStorage.clear();
  fake.session.state.me.id = ME;
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(() => { act(() => root.unmount()); box.remove(); at(NOW as unknown as string); });

describe("the answer about the chosen place", () => {
  it("fails: the way to the night is there and filled, and the place comes later", async () => {
    at(NIGHT);
    await open({ getResult: no });
    expect(box.textContent).toContain("We can't show the place right now");
    expect(filled()).toEqual(["Open the night"]);
    expect(link("Open the night")!.getAttribute("href")).toBe(`/night/${PLAN}`);
    fake.answers.getResult = async () => ({ result: makeResult() });
    await again();
    expect(box.querySelector('[data-testid="no-result"]')).toBeNull();
    expect(box.textContent).toContain("Saffron Yard");
    expect(filled()).toEqual(["Open the night"]);
  });
  it("fails later: what is on the page stays", async () => {
    at(NIGHT);
    await open();
    fake.answers.getResult = no;
    await again();
    expect(box.querySelector('[data-testid="no-result"]')).toBeNull();
    expect(box.querySelector(".plw-itson")).not.toBeNull();
    expect(filled()).toEqual(["Open the night"]);
  });
  it("fails the day before: no way to a night that has not come", async () => {
    at("2026-12-04T12:00:00+03:00");
    await open({ getResult: no });
    expect(box.querySelector('[data-testid="no-result"]')).not.toBeNull();
    expect(link("Open the night")).toBeUndefined();
  });
});

describe("\"Open the night\" and what loads late", () => {
  it("stands with the headline, once, before Tilly's words", async () => {
    at(NIGHT);
    await open();
    expect(links().filter((b) => words(b) === "Open the night")).toHaveLength(1);
    expect(link("Open the night")!.closest(".plw-itson-head")).not.toBeNull();
  });
  it("\"Directions\" has its room before the place is read, and gives it up when the place can't be read", async () => {
    at(NIGHT);
    let answer!: (ok: boolean) => void;
    const slow = () => new Promise((r, x) => { answer = (ok) => (ok ? r({ place: makePlace() }) : x(new Error("no"))); });
    await open({ getPlace: slow });
    const row = () => [...link("Square up")!.parentElement!.children].map((x) => [words(x), (x as HTMLElement).style.visibility]);
    expect(row()).toEqual([["Directions", "hidden"], ["Square up", ""]]);
    expect(link("Directions")).toBeUndefined();
    await act(async () => answer(true));
    expect(row()).toEqual([["Directions", ""], ["Square up", ""]]);
    act(() => root.unmount());
    root = createRoot(box);
    await open({ getPlace: slow });
    await act(async () => answer(false));
    expect(row()).toEqual([["Square up", ""]]);
  });
});

describe("opened with no connection", () => {
  const down = () => Promise.reject(new ApiCallError(0, "network", "x"));
  it("leads to the copy of the night this browser keeps, for this person only", async () => {
    at(NIGHT);
    await open({ getPlan: down });
    expect(link("Open the saved copy of the night")).toBeUndefined();
    act(() => root.unmount());
    saveCard(buildCard({ plan: makePlan({ status: "locked" }, ME), winner: makePitches()[0]!, place: makePlace(), myId: ME }), Date.now());
    root = createRoot(box);
    await open({ getPlan: down });
    expect(link("Open the saved copy of the night")!.getAttribute("href")).toBe(`/night/${PLAN}`);
    act(() => root.unmount());
    fake.session.state.me.id = "99999999-0000-4000-8000-000000000000";
    root = createRoot(box);
    await open({ getPlan: down });
    expect(link("Open the saved copy of the night")).toBeUndefined();
  });
});
