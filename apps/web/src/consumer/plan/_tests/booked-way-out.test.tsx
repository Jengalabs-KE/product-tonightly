// @vitest-environment jsdom
// pwfix-cantcome (catalogue D7): once a table is asked for or booked, a friend can still say they can't
// come or leave, the organiser can still call it off and is given the words for the venue, and the
// booking page says when the table and the people coming no longer match.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlanHome } from "../PlanHome";
import { SelfBookingScreen } from "../SelfBooking";
import { makeData, makePlace, makePlan, makeResult, member, ME, PLAN, WANJIRU } from "./world";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLElement.prototype.scrollTo = () => undefined;

const fake = vi.hoisted(() => {
  const answers: Record<string, () => Promise<unknown>> = {};
  const calls: string[] = [];
  const session = {
    state: { status: "signed-in", me: { id: "" } },
    api: { call: (name: string) => { calls.push(name); return (answers[name] ?? (() => new Promise(() => undefined)))(); } },
    getToken: async () => null,
  };
  return { answers, calls, session };
});
vi.mock("../../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../../session/SessionProvider")>()),
  useSession: () => fake.session,
}));

const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
let root: Root | null = null;
async function mount(node: ReactNode): Promise<HTMLElement> {
  document.body.innerHTML = "<div></div>";
  const box = document.body.firstElementChild as HTMLElement;
  root = createRoot(box);
  await act(async () => root!.render(node));
  await settle();
  return box;
}
const button = (box: HTMLElement, text: string) => [...box.querySelectorAll("button")].filter((b) => b.textContent === text);
const tap = async (box: HTMLElement, text: string) => {
  const found = button(box, text);
  expect(found.length, text).toBeGreaterThan(0);
  await act(async () => found.at(-1)!.click());
  await settle();
};

const decided = (status: "locked" | "booking" | "booked" | "happened") => ({ status, agreedWindow: makePlan().proposedWindow, deadline: null });
const home = (status: "booking" | "booked" | "happened", as = ME, over: Partial<ReturnType<typeof makePlan>> = {}) =>
  <PlanHome planId={PLAN} initial={{ data: makeData({ as, planOver: { ...decided(status), ...over }, result: makeResult() }), decided: { place: makePlace() } }} />;

beforeEach(() => {
  for (const k of Object.keys(fake.answers)) delete fake.answers[k];
  fake.calls.length = 0;
  localStorage.clear();
  fake.session.state.me.id = ME;
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
});

describe("a plan with a table asked for or booked", () => {
  it.each(["booking", "booked"] as const)("a friend can say they can't make it, or leave (%s)", async (status) => {
    fake.session.state.me.id = WANJIRU;
    const box = await mount(home(status, WANJIRU));
    expect(button(box, "Leave this plan")).toHaveLength(1);
    await tap(box, "Can't make it");
    expect(fake.calls).toContain("setMyState");
  });

  it("a friend who said they can't is told so, without talk of pitches and votes", async () => {
    const box = await mount(home("booked", WANJIRU, { myState: "out" }));
    expect(box.textContent).toContain("You said you can't make it. You can change your mind here.");
  });

  it("the organiser can call it off, and is given the words for the venue", async () => {
    const box = await mount(home("booked"));
    fake.answers.cancelPlan = () => Promise.resolve({ toSend: [{ bookingId: "b", placeId: "p", messageToSend: "Hi, we have to cancel our table." }] });
    await tap(box, "Call the plan off");
    await tap(box, "Call it off");
    expect(fake.calls).toContain("cancelPlan");
    expect(box.textContent).toContain("Plansy has not told the venue");
    expect(box.textContent).toContain("Hi, we have to cancel our table.");
  });

  it("an organiser on their own is not offered to leave a table behind", async () => {
    const box = await mount(home("booked", ME, { members: [member(ME)] }));
    expect(button(box, "Call the plan off")).toHaveLength(1);
    expect(button(box, "Leave this plan")).toHaveLength(0);
  });

  it("nothing is offered once the night has happened", async () => {
    const box = await mount(home("happened"));
    for (const text of ["Can't make it", "Leave this plan", "Call the plan off"]) expect(button(box, text)).toHaveLength(0);
  });
});

describe("the booking page counts the people coming now", () => {
  const booking = (partySize: number) => ({
    id: "77777777-7777-4777-8777-777777777771", planId: PLAN, placeId: makePlace().id, route: "message" as const, state: "confirmed" as const, label: "Confirmed by you" as const, code: "TNL-4F2K",
    slot: "2026-12-05T16:00:00.000Z", confirmedSlot: null, partySize, spendPerHeadMinor: null, approvalNeeded: null, insideStandingApproval: false, arrivedAt: null, createdAt: "2026-12-04T12:00:00.000Z",
  });
  const page = (partySize: number, as = ME) => {
    const { id, name, phone, whatsapp } = makePlace();
    return <SelfBookingScreen planId={PLAN} initial={{ plan: makePlan(decided("booked"), as), placeId: id, placeName: name, booking: booking(partySize), contact: { phone, whatsapp } }} />;
  };
  // Two are in (ME and WANJIRU); OTIENO is a maybe.
  it("says when the table is for more than are coming", async () => {
    expect((await mount(page(4))).textContent).toContain("2 people are coming now, and the table is for 4. Tell them.");
  });
  it("says nothing when they match, or to a friend", async () => {
    expect((await mount(page(2))).textContent).not.toContain("coming now");
    await act(async () => root!.unmount());
    expect((await mount(page(4, WANJIRU))).textContent).not.toContain("coming now");
  });
});
