// The organiser's self-booking screen and its calls. Made-up plan, place and booking; the API is a
// stand-in fetch. The screen is drawn on the server and checked as HTML, like the other plan views.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiCallError, Booking } from "@tonightly/contracts";
import { PlanTheme } from "../kit";
import { bookingWords, isMadeUp, peopleText, SelfBookingScreen, suggestedSlot, whatsappDigits, type SelfBookingInitial } from "../SelfBooking";
import { callSelf, phaseOf } from "../selfBookingCalls";
import { makePlan, PLACE_A, PLAN, WANJIRU } from "./world";
import "./views";

const BOOKING_ID = "77777777-7777-4777-8777-777777777771";
const booking = (over: Record<string, unknown> = {}): Booking =>
  Booking.parse({
    id: BOOKING_ID, planId: PLAN, placeId: PLACE_A, route: "message", state: "handed_off", label: "Not confirmed yet", code: "TNL-4F2K",
    slot: "2026-12-05T16:00:00.000Z", confirmedSlot: null, partySize: 3, spendPerHeadMinor: null, approvalNeeded: null, insideStandingApproval: false,
    arrivedAt: null, createdAt: "2026-12-04T12:00:00.000Z", ...over,
  });

const draw = (initial: Partial<SelfBookingInitial>) =>
  renderToStaticMarkup(<PlanTheme><SelfBookingScreen planId={PLAN} initial={{ plan: makePlan({ status: "locked" }), placeId: PLACE_A, placeName: "Saffron Yard", booking: null, ...initial }} /></PlanTheme>);

describe("self booking: which part shows", () => {
  it("starts on a locked plan with no live booking", () => {
    expect(phaseOf("locked", null)).toBe("start");
    expect(phaseOf("locked", booking({ state: "declined" }))).toBe("start");
    expect(phaseOf("voting", null)).toBe("none");
  });
  it("asks while the booking is handed off, shows the result once it is confirmed", () => {
    expect(phaseOf("booking", booking())).toBe("ask");
    expect(phaseOf("booked", booking({ state: "confirmed", label: "Confirmed by you" }))).toBe("done");
    expect(phaseOf("booking", booking({ state: "draft", approvalNeeded: { reasons: ["party_size"] } }))).toBe("waiting_ok");
  });
  it("suggests the agreed time, else the asked-for window", () => {
    expect(suggestedSlot(makePlan())).toBe("2026-12-05T16:00:00.000Z");
  });
});

describe("self booking: the screen", () => {
  it("lets the organiser start a booking by message, call or walk-in", () => {
    const html = draw({});
    for (const t of ["I sent the message", "I called them", "We walked in", "Table time", "How many"]) expect(html).toContain(t);
    expect(html).not.toContain("say yes?");
  });
  it("asks \"Did <place> say yes?\" with Yes, No and Another time", () => {
    const html = draw({ plan: makePlan({ status: "booking" }), booking: booking() });
    expect(html).toContain("Did Saffron Yard say yes?");
    for (const t of [">Yes<", ">No<", ">Another time<", "TNL-4F2K"]) expect(html).toContain(t);
    expect(html).not.toContain("I sent the message");
    expect(html).toContain("The organiser asked them. Plansy has not messaged them.");
  });
  it("says \"Confirmed by you\" once they said yes", () => {
    const html = draw({ plan: makePlan({ status: "booked" }), booking: booking({ state: "confirmed", label: "Confirmed by you", confirmedSlot: "2026-12-05T16:00:00.000Z" }) });
    expect(html).toContain("Confirmed by you");
    expect(html).not.toContain(">Yes<");
  });
});

describe("self booking: asking the venue (journey faults F4 and F5)", () => {
  const contact = { phone: "+254 000 000 111", whatsapp: "+254 000 000 222" };
  it("links the organiser's own WhatsApp with the words written, and says Plansy sent nothing", () => {
    const html = draw({ contact });
    expect(html).toContain("https://wa.me/254000000222?text=Hi%20Saffron%20Yard%2C%20could%20we%20book%20a%20table%20for%202%2C");
    for (const t of ["Message them on your WhatsApp", "Plansy has not messaged them, and won&#x27;t.", 'href="tel:+254000000111"', "Nothing is saved until you tap one of these."]) expect(html).toContain(t);
  });
  it("shows the words to copy and Call when there is no WhatsApp number", () => {
    const html = draw({ contact: { ...contact, whatsapp: null } });
    expect(html).not.toContain("wa.me");
    for (const t of ["could we book a table for 2", "Copy the message", "Call +254 000 000 111"]) expect(html).toContain(t);
  });
  it("offers no call when there is no phone either", () => expect(draw({ contact: { phone: null, whatsapp: null } })).not.toContain("tel:"));
  it.each(["Demo Rooftop (demo)", "Demo Rooftop (Demo) "])("never opens a number for a made-up venue: %s", (placeName) => {
    const html = draw({ placeName, contact });
    expect(isMadeUp(placeName)).toBe(true);
    expect(html).not.toMatch(/wa\.me|tel:/);
    expect(html).toContain("This is a made-up venue");
  });
  it("has no message, WhatsApp or call for a place we know is shut, and can still save a table", () => {
    const html = draw({ contact: { ...contact, status: "closed_permanently" } });
    expect(html).toContain("We have Saffron Yard as closed, so there is no message to send.");
    expect(html).not.toMatch(/wa\.me|tel:|could we book|Copy the message|Ask Saffron Yard yourself|we write the message/);
    for (const t of ["Table time", "How many", "I called them"]) expect(html).toContain(t);
    for (const status of ["open", "unverified"]) expect(draw({ contact: { ...contact, status } })).toContain("wa.me");
  });
  it("takes only a full international number", () => {
    expect(whatsappDigits("+254 (000) 000-222")).toBe("254000000222");
    for (const bad of [null, "", "0700 000 222", "12", "call us"]) expect(whatsappDigits(bad)).toBeNull();
  });
  it("says 1 person and 2 people", () => {
    expect([peopleText(1), peopleText(2)]).toEqual(["1 person", "2 people"]);
    for (const [status, state] of [["booking", "handed_off"], ["booked", "confirmed"]] as const) {
      const html = draw({ plan: makePlan({ status }), booking: booking({ state, partySize: 1 }) });
      expect(html).toContain("1 person. Ref");
      expect(html).not.toContain("1 people");
    }
  });
  it("leaves out a name nobody gave", () => expect(bookingWords(null, 1, "2026-12-05T16:00:00.000Z", " ")).toMatch(/^Hi, could we book a table for 1, Sat.*\? Thank you\.$/));
});

describe("self booking: the calls", () => {
  const fake = (status: number, body: unknown) => {
    const seen: Array<{ url: string; init: RequestInit }> = [];
    const f = (async (url: string, init: RequestInit) => { seen.push({ url, init }); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
    return { f, seen };
  };
  const base = { getToken: async () => "tok", baseUrl: "http://api.test/" };

  it("records a booking with the organiser's token", async () => {
    const { f, seen } = fake(201, { booking: booking(), withdrewBookingId: null });
    await callSelf({ ...base, fetch: f }, "recordSelfBooking", { params: { planId: PLAN }, body: { route: "call", placeId: PLACE_A, slot: "2026-12-05T16:00:00.000Z", partySize: 3, saidYes: false } });
    expect(seen[0]!.url).toBe(`http://api.test/plans/${PLAN}/bookings/self`);
    expect(seen[0]!.init.method).toBe("POST");
    expect((seen[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(String(seen[0]!.init.body))).toMatchObject({ route: "call", partySize: 3, saidYes: false });
  });
  it("answers on the booking's own path", async () => {
    const { f, seen } = fake(200, { booking: booking({ state: "confirmed", label: "Confirmed by you" }) });
    await callSelf({ ...base, fetch: f }, "answerSelfBooking", { params: { planId: PLAN, bookingId: BOOKING_ID }, body: { answer: "no" } });
    expect(seen[0]!.url).toBe(`http://api.test/plans/${PLAN}/bookings/${BOOKING_ID}/answer`);
    expect(JSON.parse(String(seen[0]!.init.body))).toEqual({ answer: "no" });
  });
  it("turns the API's refusal into an ApiCallError", async () => {
    const { f } = fake(403, { error: { code: "forbidden", message: "Only the organiser can do that." } });
    await expect(callSelf({ ...base, fetch: f }, "planBooking", { params: { planId: PLAN } })).rejects.toMatchObject({ status: 403, code: "forbidden" } satisfies Partial<ApiCallError>);
  });
});

describe("self booking: the page", () => {
  it("lives at /plans/<id>/booking, where the worker's question links", () => {
    expect(existsSync(resolve(import.meta.dirname, "../../../../app/(consumer)/plans/[planId]/booking/page.tsx"))).toBe(true);
  });
  it("loads the calls when first used, so the first screen stays light", () => {
    // Anything imported for good here brings the contract's checks onto the first screen (first-screen-check.mjs).
    for (const f of ["SelfBooking.tsx", "selfBookingPhase.ts"]) {
      const src = readFileSync(resolve(import.meta.dirname, "..", f), "utf8");
      expect(src, f).not.toMatch(/^import (?!type )[^;]*from "(\.\/selfBookingCalls|@tonightly\/contracts)"/m);
    }
    expect(readFileSync(resolve(import.meta.dirname, "../SelfBooking.tsx"), "utf8")).toContain('await import("./selfBookingCalls")');
  });
});

describe("self booking: hand-offs (pf25)", () => {
  const desk = { withDesk: true, line: "Our desk is handling this booking. Nothing is booked until the venue says yes.", nameChange: null };
  const renamed = { withDesk: false, line: "You run this plan now. The venue still has the old name for the table. Tell them, then tap the button.", nameChange: { name: "Newlead", messageToSend: "Hi, please put it under Newlead now." } };

  it("says a person on the desk has it, and offers no OK of the organiser's own", () => {
    const html = draw({ plan: makePlan({ status: "booking" }), booking: booking({ route: "agent", state: "counter_offered", handoff: desk }) });
    expect(html).toContain("Nothing is booked until the venue says yes.");
    expect(html).not.toContain("waits for your OK");
    expect(html).not.toContain("Confirmed by you");
  });
  it("shows a new organiser the words for the venue, with the button to say they told them", () => {
    const html = draw({ plan: makePlan({ status: "booked" }), booking: booking({ state: "confirmed", label: "Confirmed by you", handoff: renamed }) });
    expect(html).toContain("You run this plan now.");
    expect(html).toContain("please put it under Newlead now.");
    expect(html).toContain("Plansy sends nothing.");
    expect(html).toContain("I&#x27;ve told them");
  });
  it("says nothing about hand-offs without one", () => {
    const html = draw({ plan: makePlan({ status: "booked" }), booking: booking({ state: "confirmed", label: "Confirmed by you" }) });
    expect(html).not.toContain("run this plan now");
  });
  it("sends the tap with no body", async () => {
    const seen: Array<{ url: string; body: unknown }> = [];
    const fetch = (async (url: string, init: RequestInit) => {
      seen.push({ url, body: init.body });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as never;
    await callSelf({ getToken: async () => "t", baseUrl: "http://api.test", fetch }, "tellNameChange", { params: { planId: PLAN, bookingId: BOOKING_ID } });
    expect(seen).toEqual([{ url: `http://api.test/plans/${PLAN}/bookings/${BOOKING_ID}/name-told`, body: undefined }]);
  });
});

describe("self booking: a friend reads, and a no is said (pwfix9)", () => {
  const friend = (status: "locked" | "booking" | "booked") => makePlan({ status }, WANJIRU);
  const contact = { phone: "+254 000 000 111", whatsapp: "+254 000 000 222" };
  it("draws no buttons or message for a member", () => {
    for (const html of [
      draw({ plan: friend("locked"), contact }),
      draw({ plan: friend("booking"), booking: booking(), contact }),
      draw({ plan: friend("booked"), booking: booking({ state: "confirmed", label: "Confirmed by Amani" }), contact }),
    ]) {
      expect(html).not.toContain("<button");
      expect(html).not.toContain("wa.me");
      expect(html).not.toContain("could we book a table");
      expect(html).not.toContain("say yes?");
    }
    expect(draw({ plan: friend("locked") })).toContain("The organiser books the table. Nothing is booked yet.");
    expect(draw({ plan: friend("booking"), booking: booking() })).toContain("The organiser has asked Saffron Yard. No yes is saved yet.");
    expect(draw({ plan: friend("booked"), booking: booking({ state: "confirmed", label: "Confirmed by Amani" }) })).toContain("Confirmed by Amani");
  });
  it("says they said no when the last booking was declined", () => {
    const no = booking({ state: "declined", label: "They said no" });
    expect(draw({ booking: no })).toContain("Saffron Yard said no. Try another time, or another place.");
    expect(draw({ plan: friend("locked"), booking: no })).toContain("Saffron Yard said no.");
    expect(draw({})).not.toContain("said no");
  });
});
