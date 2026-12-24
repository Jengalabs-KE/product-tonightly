// @vitest-environment jsdom
// The booking page in use (journey faults F3 and F4): opening WhatsApp records nothing, and what is
// recorded is the plan as it is at that moment. The API is a stub; all data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Plan } from "../words";
import { makePlan, makePitches, makeResult, PLACE_A, PLACE_B, PITCH_B, PLAN } from "./world";

const server = vi.hoisted(() => ({ plan: null as unknown, booking: null as unknown, winner: "", place: {} as Record<string, unknown>, recorded: [] as Array<Record<string, unknown>>, refuse: null as string | null, trust: null as string | null, outside: false, cancelled: [] as unknown[] }));
vi.mock("../../session/SessionProvider", async (original) => {
  const api = {
    call: async (name: string, input: { params: { placeId?: string } }) => {
      const w = await import("./world");
      if (name === "getPlan") {
        if (server.outside) throw new (await import("@tonightly/contracts")).ApiCallError(404, "not_found", "No such Plan.");
        return { plan: server.plan };
      }
      if (name === "listPitches") return { pitches: w.makePitches() };
      if (name === "getResult") return { result: w.makeResult({ winningPitchId: server.winner }) };
      if (name === "getPlace") return { place: w.makePlace({ id: input.params.placeId!, ...(input.params.placeId === w.PLACE_B ? { name: "Blue Door Bar", whatsapp: "+254000000333" } : {}), ...server.place }) };
      throw new Error(`not expected: ${name}`);
    },
  };
  const session = { api, getToken: async () => "tok", state: { status: "signed-in", me: { id: "7d4e79da-7d92-406c-b496-ccbc7378f047" } } };
  return { ...(await original<typeof import("../../session/SessionProvider")>()), useSession: () => session };
});
vi.mock("../selfBookingCalls", () => ({
  callSelf: async (_c: unknown, name: string, req: { body?: Record<string, unknown>; params?: unknown }) => {
    if (name === "bookingTrust") return { message: server.trust };
    if (name === "cancelSelfBooking") {
      server.cancelled.push((req as { params?: unknown }).params);
      server.booking = { ...(server.booking as object), state: "cancelled_by_user", label: "Cancelled" };
      server.plan = { ...(server.plan as object), status: "locked" };
      return { booking: server.booking, messageToSend: "Hi, we no longer need the table for 3. Ref TNL-4F2K. Sorry, and thank you." };
    }
    if (name === "recordSelfBooking") {
      if (server.refuse) throw new (await import("@tonightly/contracts")).ApiCallError(409, "conflict", server.refuse);
      server.recorded.push(req.body!);
      server.booking = { id: "b", planId: "p", placeId: req.body!.placeId, route: req.body!.route, state: "handed_off", label: "Not confirmed yet", code: "TNL-4F2K", slot: req.body!.slot, confirmedSlot: null, partySize: req.body!.partySize, approvalNeeded: null };
      server.plan = { ...(server.plan as object), status: "booking" };
    }
    return { booking: server.booking };
  },
}));
import { SelfBookingScreen } from "../SelfBooking";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let box: HTMLElement;
const coming = (count: number): Partial<Plan> => ({ status: "locked", coming: { count, maybe: 0, setByHand: false, names: [] } });
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); });
const back = async () => { await act(async () => void document.dispatchEvent(new Event("visibilitychange"))); await settle(); };
const field = (label: string) => [...box.querySelectorAll("input")].find((i) => box.querySelector(`label[for="${i.id}"]`)?.textContent?.includes(label))!;
const type = (label: string, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(label), value);
  field(label).dispatchEvent(new Event("input", { bubbles: true }));
});
const button = (label: string) => [...box.querySelectorAll("button")].find((b) => b.textContent === label);
const tap = async (label: string) => { await act(async () => button(label)!.click()); await settle(); };
/** The card with the buttons: a reason shown anywhere else is off a phone's screen. */
const reason = () => box.querySelector('section[aria-labelledby="asked-h"] [role="alert"]')?.textContent ?? null;
const wa = () => box.querySelector<HTMLAnchorElement>('a[href*="wa.me"]');
const openWhatsApp = async () => { wa()!.addEventListener("click", (e) => e.preventDefault()); await act(async () => wa()!.click()); };

beforeEach(async () => {
  Object.assign(server, { plan: makePlan(coming(3)), booking: null, winner: makeResult().winningPitchId, place: {}, recorded: [], refuse: null, trust: null, outside: false, cancelled: [] });
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root.render(<SelfBookingScreen planId={PLAN} />));
  await settle();
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

describe("asking the venue", () => {
  it("records nothing when WhatsApp opens and the organiser comes back without sending", async () => {
    expect(decodeURIComponent(wa()!.href)).toContain("Hi Saffron Yard, could we book a table for 3,");
    await openWhatsApp();
    await back();
    expect(box.textContent).toContain("Did you send it? Plansy has not messaged them.");
    expect(box.textContent).not.toContain("say yes?");
    expect(server.recorded).toEqual([]);
  });
  it("records it once they say they sent it", async () => {
    await openWhatsApp();
    await tap("I sent the message");
    expect(server.recorded).toMatchObject([{ route: "message", placeId: PLACE_A, partySize: 3, saidYes: false, tableName: "Amani" }]);
    expect(box.textContent).toContain("Did Saffron Yard say yes?");
    expect(box.textContent).toContain("The organiser asked them. Plansy has not messaged them.");
  });
  it("says what to add when a field is empty", async () => {
    await type("How many", "");
    expect(wa()).toBeNull();
    await tap("I called them");
    expect(reason()).toBe("Add how many, from 1 to 40.");
    expect(server.recorded).toEqual([]);
  });
  it("shows why nothing was saved beside the buttons, once, when the API refuses", async () => {
    server.refuse = "You already hold 2 tables on other plans. Free one first.";
    await tap("I sent the message");
    expect(reason()).toBe(server.refuse);
    expect(box.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(box.textContent).not.toContain("say yes?");
  });
  it("says it above the message when this organiser can't book, before they ask anyone", async () => {
    server.trust = "You already hold 2 tables on other plans. Free one first.";
    await back();
    const card = box.querySelector('section[aria-labelledby="start-h"]')!.textContent!;
    expect(card).toContain(server.trust);
    expect(card.indexOf(server.trust)).toBeLessThan(card.indexOf("could we book a table"));
    server.trust = null;
    await back();
    expect(box.textContent).not.toContain("You already hold");
  });
  it("says \"Copied\" only while the copied words are the ones on the page", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => undefined } });
    server.place = { whatsapp: null };
    await back();
    await tap("Copy the message");
    expect(button("Copied")).toBeTruthy();
    await type("How many", "5");
    expect(button("Copied")).toBeUndefined();
    expect(button("Copy the message")).toBeTruthy();
  });
});

describe("the number", () => {
  it("follows someone who joins while the page is open, and says the message had the old one", async () => {
    await openWhatsApp();
    server.plan = makePlan(coming(4));
    await back();
    expect(field("How many").value).toBe("4");
    expect(box.textContent).toContain("Your message said 3, and the table is for 4 now.");
  });
  it("is never recorded wrong: someone joined a second ago, so the organiser sees 4 first", async () => {
    server.plan = makePlan(coming(4));
    await tap("I sent the message");
    expect(server.recorded).toEqual([]);
    expect(reason()).toBe("The plan just changed, so nothing is saved yet. It is now Saffron Yard, Sat 5 Dec, 7:00 pm, for 4 people. If that is right, tap again.");
    expect(field("How many").value).toBe("4");
    await tap("I sent the message");
    expect(server.recorded).toMatchObject([{ partySize: 4 }]);
  });
  it("the organiser typed is kept", async () => {
    await type("How many", "6");
    server.plan = makePlan(coming(4));
    await back();
    expect(field("How many").value).toBe("6");
    await tap("I called them");
    expect(server.recorded).toMatchObject([{ route: "call", partySize: 6 }]);
  });
});

describe("the time", () => {
  it("that moved after the message was opened is said", async () => {
    await openWhatsApp();
    expect(box.textContent).not.toContain("Your message said");
    server.plan = makePlan({ ...coming(3), agreedWindow: { start: "2026-12-05T18:30:00.000Z", end: "2026-12-05T20:30:00.000Z" } });
    await back();
    expect(field("Table time").value).toBe("21:30");
    expect(box.textContent).toContain("Your message said Sat 5 Dec, 7:00 pm, and the table is for Sat 5 Dec, 9:30 pm now. Tell them that too.");
  });
});

describe("the place", () => {
  it("that said yes is the only one: a new place has not", async () => {
    const yes = () => box.querySelector<HTMLElement>('[role="switch"]')!;
    await act(async () => yes().click());
    expect(yes().getAttribute("aria-checked")).toBe("true");
    server.winner = PITCH_B;
    await back();
    expect(yes().getAttribute("aria-checked")).toBe("false");
    await tap("I called them");
    expect(server.recorded).toMatchObject([{ placeId: PLACE_B, saidYes: false }]);
  });
  it("is the plan's new one after the first venue said no", async () => {
    expect(makePitches().find((p) => p.id === PITCH_B)!.placeId).toBe(PLACE_B);
    server.booking = { id: "b", planId: PLAN, placeId: PLACE_A, route: "message", state: "declined", slot: "2026-12-05T16:00:00.000Z", partySize: 3 };
    server.winner = PITCH_B;
    await back();
    expect(wa()!.href).toContain("wa.me/254000000333?text=Hi%20Blue%20Door%20Bar");
    await tap("I sent the message");
    expect(server.recorded).toMatchObject([{ placeId: PLACE_B }]);
  });
  it("is still offered, with words to copy, when its page can't say how to reach it", async () => {
    server.place = { whatsapp: null, phone: null };
    await back();
    expect(wa()).toBeNull();
    expect(button("Copy the message")).toBeTruthy();
  });
});

describe("the booking page after a yes, and for someone outside (pwfix9)", () => {
  it("has Cancel on a saved table, asks once more, calls the route and gives the words to send", async () => {
    server.booking = { id: "b1", planId: PLAN, placeId: PLACE_A, route: "call", state: "confirmed", label: "Confirmed by you", code: "TNL-4F2K", slot: "2026-12-05T16:00:00.000Z", confirmedSlot: "2026-12-05T16:00:00.000Z", partySize: 3, approvalNeeded: null, arrivedAt: null };
    server.plan = { ...(server.plan as object), status: "booked" };
    await back();
    await tap("Cancel this table");
    expect(server.cancelled).toEqual([]);
    await tap("Yes, cancel it");
    expect(server.cancelled).toEqual([{ planId: PLAN, bookingId: "b1" }]);
    expect(box.textContent).toContain("Plansy has not told them.");
    expect(box.textContent).toContain("Hi, we no longer need the table for 3. Ref TNL-4F2K.");
  });
  it("says it cannot find the plan, with no Try again", async () => {
    server.outside = true;
    await act(async () => root.unmount());
    root = createRoot(box);
    await act(async () => root.render(<SelfBookingScreen planId={PLAN} />));
    await settle();
    expect(box.textContent).toContain("We can't find that plan");
    expect(box.textContent).not.toContain("Try again");
    expect(box.textContent).not.toContain("Something went wrong");
  });
});
