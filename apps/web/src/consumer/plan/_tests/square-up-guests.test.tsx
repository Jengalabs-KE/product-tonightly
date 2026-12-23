// @vitest-environment jsdom
// pxsplit: friends who came by the plan link are in the bill calculator: listed, counted, and able to be added or left out.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCallError, type PlanComing } from "@tonightly/contracts";
import { ME, OTIENO, PLAN, WANJIRU, makePlan, member } from "./world";
import type { Plan } from "../words";

const { api } = vi.hoisted(() => ({ api: { call: vi.fn() } }));
vi.mock("../../session/SessionProvider", () => ({ useSession: () => ({ api }) }));
import { SquareUp } from "../SquareUp";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const guest = (n: number, firstName: string, over: object = {}) => ({ guestId: `99999999-9999-4999-8999-99999999999${n}`, kind: "light", firstName, state: "in", theyKnow: true, claimed: false, approved: true, ...over });
const GUESTS = [guest(1, "Akinyi"), guest(2, "Baraka"), guest(3, "Chebet", { state: "invited" }), guest(4, "Gone", { state: "out" }), guest(5, "Waiting", { approved: false })];
const coming = (over: Partial<PlanComing> = {}): PlanComing => ({
  count: 4, maybe: 0, setByHand: false,
  names: [{ firstName: "Amani", guest: false }, { firstName: "Wanjiru", guest: false }, { firstName: "Akinyi", guest: true }, { firstName: "Baraka", guest: true }], ...over,
});
const locked = (over: Partial<Plan> = {}, as = ME) => makePlan({ status: "locked", deadline: null, members: [member(ME), member(WANJIRU)], coming: coming(), ...over }, as);

let plan: Plan;
let guests: () => unknown;
let root: Root;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
async function open() {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<SquareUp planId={PLAN} />));
  await settle();
}
const page = () => document.body.textContent ?? "";
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!;
const tap = async (label: string) => { expect(button(label), label).toBeTruthy(); await act(async () => button(label).click()); await settle(); };
async function total(value: string) {
  const el = document.querySelector<HTMLInputElement>('input[placeholder="e.g. 14,600"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const shares = () => [...document.querySelectorAll(".plw-share-line")].map((li) => [...li.children].map((x) => x.textContent).join(": "));

beforeEach(() => {
  plan = locked();
  guests = () => ({ guests: GUESTS });
  api.call.mockReset();
  api.call.mockImplementation(async (name: string) => {
    if (name === "getPlan") return { plan };
    if (name === "listPlanGuests") return guests();
    throw new Error(`unexpected call: ${name}`);
  });
});
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; });

describe("the bill calculator with guests who came by the link", () => {
  it("the organiser's split counts and names the guests who are in", async () => {
    await open();
    expect(page()).toContain("Who's paying · 4");
    await tap("No tip");
    await total("4,000");
    await tap("Work it out");
    expect(shares()).toEqual(["Amani: KSh 1,000", "Wanjiru: KSh 1,000", "Akinyi (guest): KSh 1,000", "Baraka (guest): KSh 1,000"]);
  });
  it("a guest who has not answered can be added, one who is in can be left out, and the rest are not listed", async () => {
    await open();
    await tap("Chebet (guest)");
    expect(page()).toContain("Who's paying · 5");
    await tap("Akinyi (guest)");
    await tap("Baraka (guest)");
    expect(page()).toContain("Who's paying · 3");
    expect(page()).not.toMatch(/Gone|Waiting/);
  });
  it("another member's split has the same guests, without asking for the organiser's list", async () => {
    plan = locked({}, WANJIRU);
    await open();
    expect(page()).toContain("Who's paying · 4");
    expect(button("Akinyi (guest)")).toBeTruthy();
    expect(api.call.mock.calls.map((c) => c[0])).toEqual(["getPlan"]);
  });
  it("someone who is in but not named to this member is still counted", async () => {
    plan = locked({ coming: coming({ count: 5 }) }, WANJIRU);
    await open();
    expect(page()).toContain("Who's paying · 5");
    expect(button("Another person")).toBeTruthy();
  });
  it("a head count set by hand adds nobody", async () => {
    plan = locked({ coming: coming({ count: 12, setByHand: true }) }, WANJIRU);
    await open();
    expect(page()).toContain("Who's paying · 4");
  });
  it("tells a member how many people a head count set by hand has that this split does not", async () => {
    const left = () => document.querySelector('[data-testid="hand-count-left-out"]')?.textContent ?? null;
    plan = locked({ coming: coming({ count: 12, setByHand: true }) }, WANJIRU);
    await open();
    expect(left()).toBe("8 more people aren't in this split. The head count was set to 12 by hand. The shares here may be too high until their part is off the bill.");
    await act(async () => root.unmount());
    plan = locked({ coming: coming({ count: 5, setByHand: true }) }, WANJIRU);
    await open();
    expect(left()).toMatch(/^1 more person isn't in this split\. /);
    await act(async () => root.unmount());
    plan = locked({ coming: coming({ count: 4, setByHand: true }) }, WANJIRU);
    await open();
    expect(left()).toBeNull();
    await act(async () => root.unmount());
    plan = locked({ coming: coming({ count: 12, setByHand: true }) }); // the organiser has the whole guest list
    await open();
    expect(left()).toBeNull();
  });
  it("the notice about a head count set by hand follows who is in the split now (pxsplit2)", async () => {
    const left = () => document.querySelector('[data-testid="hand-count-left-out"]')?.textContent ?? null;
    plan = locked({ members: [member(ME), member(WANJIRU), member(OTIENO, { state: "out" })], coming: coming({ count: 5, setByHand: true }) }, WANJIRU);
    await open();
    expect(left()).toMatch(/^1 more person isn't in this split\. /);
    await tap("Otieno");
    expect(left()).toBeNull();
    await tap("Otieno");
    await tap("Akinyi (guest)");
    expect(left()).toMatch(/^2 more people aren't in this split\. /);
  });
  it("with no organiser left, says that nobody can be named to settle with", async () => {
    plan = locked({ organiserId: null, members: [member(WANJIRU), member(OTIENO)] }, WANJIRU);
    await open();
    expect(page()).toContain("This plan has no organiser any more, so we can't name who to settle with. Send your share to whoever paid, from your own M-Pesa.");
    expect(page()).not.toContain("the organiser");
    await total("4,000");
    await tap("Work it out");
    expect(shares()).toHaveLength(4);
    expect(page()).not.toContain("the organiser");
  });
  it("a plan with no guests, or an older API with no count, lists its members as before", async () => {
    plan = locked({ coming: undefined, members: [member(ME), member(WANJIRU), member(OTIENO, { state: "maybe" })] }, WANJIRU);
    await open();
    expect(page()).toContain("Who's paying · 3");
  });
  it("says when the guests did not load, and Reload adds them without undoing a choice", async () => {
    guests = () => { throw new ApiCallError(503, "unavailable", "Try again in a moment."); };
    await open();
    expect(page()).toContain("Guests who joined by the link didn't load, so they aren't in the split.");
    await tap("Wanjiru");
    expect(page()).toContain("Who's paying · 1");
    guests = () => ({ guests: GUESTS });
    await tap("Reload guests");
    expect(page()).toContain("Who's paying · 3");
    expect(page()).not.toContain("didn't load");
  });
});
