/**
 * T51 (plan/18 section 2c) on the form path: a submission's ticket link is an official page or nothing,
 * and asking to pay a person is spotted, queued for a person, and no number is kept. These cases need no
 * database. Every number here is made up.
 */
import { describe, expect, it } from "vitest";
import type { EventFields } from "@tonightly/contracts";
import { asksPersonalPayment, cleanConfirmedFields, cleanDraftForStorage, officialTicketUrl, reasonCodes, safeEventFields } from "../../src/modules/submissions/queue";

const PERSONAL = [
  "Tickets KES 500, M-Pesa 0712345678 to reserve",
  "Send money to 0712 345 678 via M-Pesa",
  "Pay to +254 712 345 678 before Friday",
  "Kids fun day! Pay 0712 345 678 by M-Pesa to book.",
  "Tuma 1000 kwa 0712 345 678 upate ticket",
  "Tuma pesa kwa +254 (0) 712-345-678",
  "Lipa kwa simu 07 12 34 56 78",
  "Tiketi: nitumie doh 0733 123 456 alafu nikutumie code",
  "Till: 0712-345-678",
  "Pochi la Biashara 0712 345 678",
  "Advance 500, mpesa 0712.345.678",
  "Lipa kwa 0712.345.678",
  "Send money to (0712) 345 678",
  "M-Pesa 0712/345/678 for VIP",
];
const BUSINESS = [
  "Pay via M-Pesa Paybill 123456, account TICKET",
  "Pay via M-Pesa Paybill 123456, account TICKET. Enquiries 0712 345 678",
  "Lipa na M-Pesa Buy Goods Till 5123456. Table bookings call 0712 345 678",
  "Tickets on the door",
  "Doors 19:00 on 2026-12-12, KES 1 000 - 2 500",
  "Open 07/12/2026 to 10/12/2026, entry KES 1,000",
];

describe("personal pay wording", () => {
  it.each(PERSONAL)("spots %s", (t) => expect(asksPersonalPayment(t)).toBe(true));
  it.each(BUSINESS)("leaves a business route alone: %s", (t) => expect(asksPersonalPayment(t)).toBe(false));
});

describe("official ticket links only", () => {
  it.each([
    "tel:+254712345678",
    "mailto:tickets@example.com",
    "https://wa.me/254712345678",
    "https://api.whatsapp.com/send?phone=254712345678",
    "https://t.me/fxshowtickets",
    "https://bit.ly/3fxShow",
    "https://linktr.ee/fxshow",
    "https://www.instagram.com/fx.promoter/",
    "https://m.facebook.com/fxpromoter",
    "https://venue.example/tickets?phone=0712345678",
    "https://example.com/pay?phone=0712.345.678",
    "https://example.com/pay?phone=0712/345/678",
    "https://venue.example/book?till=5123456",
    "https://tickets.example@evil.example/e/1",
  ])("drops %s", (u) => expect(officialTicketUrl(u)).toBeUndefined());

  it.each([
    "https://www.ticketsasa.com/events/fx-gengetone-friday",
    "https://mookh.com/event/fx-rhumba-sunday/",
    "https://luma.com/fx002",
    "https://venue.example/events/2026-12-12-jazz",
  ])("keeps the event page %s", (u) => expect(officialTicketUrl(u)).toBe(u));
});

describe("a form event that asks to pay a person", () => {
  const fields = {
    title: "Fx Amapiano Night. Tuma 1000 kwa 0712 345 678",
    category: "nightlife",
    startsAt: "2026-12-12T21:00:00+03:00",
    venueName: "Fx Lounge, Westlands",
    organiser: "Fx Events +254 712 345 678",
    description: "Lipa kwa simu 0712 345 678 upate ticket",
    ticketUrl: "https://wa.me/254712345678",
  } as EventFields;

  it("is queued for a person with no payment route and no number in any kept field", () => {
    const { fields: kept, personalPayment, linkRemoved } = safeEventFields(fields);
    expect(personalPayment).toBe(true);
    expect(linkRemoved).toBe(true);
    expect(kept.ticketUrl).toBeUndefined();
    const blob = JSON.stringify(kept);
    for (const n of ["712345678", "712 345 678", "345 678"]) expect(blob).not.toContain(n);
    expect(kept.title).toContain("[number removed]");
    const codes = reasonCodes({ kind: "event", fields, link: null, text: null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [], submissionId: "x", cityId: null });
    expect(codes).toContain("payment_to_personal_number");
  });

  it("a Paybill with an official page keeps its link and is not personal", () => {
    const ok = { ...fields, title: "Fx Jazz Night", organiser: "Fx Events", description: "Pay via M-Pesa Paybill 123456, account FXJAZZ", ticketUrl: "https://venue.example/events/fx-jazz" } as EventFields;
    const { fields: kept, personalPayment } = safeEventFields(ok);
    expect(personalPayment).toBe(false);
    expect(kept.ticketUrl).toBe("https://venue.example/events/fx-jazz");
    const codes = reasonCodes({ kind: "event", fields: ok, link: null, text: null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [], submissionId: "x", cityId: null });
    expect(codes).not.toContain("payment_to_personal_number");
  });
});

describe("what a draft stores (no number in payload or extracted)", () => {
  const raw = {
    link: "https://wa.me/254712345678",
    text: "Amapiano Friday. Tuma 1000 kwa 0712.345.678 upate ticket. Call (0733) 123 456",
    readFrom: "text",
    extracted: {
      fields: {
        title: "Amapiano Friday. M-Pesa 0712/345/678",
        venueName: "Pulse Club",
        organiser: "Fx Events +254 712 345 678",
        ticketUrl: "https://wa.me/254712345678",
        performers: ["DJ Kito 0712 345 678"],
        priceFromMinor: 100_000,
      },
      confidence: 0.8,
      evidence: { title: "Tuma kwa 0712 345 678", venueName: "Pulse Club" },
      flags: ["age_18_imagery"],
    },
  };
  const NUMBERS = ["712345678", "712.345.678", "712/345/678", "0712 345", "(0733)", "123 456", "254712345678", "+254 712"];

  it("stores no number anywhere and keeps the personal-pay flag", () => {
    const { payload, extracted } = cleanDraftForStorage(raw);
    const blob = JSON.stringify({ payload, extracted });
    for (const n of NUMBERS) expect(blob).not.toContain(n);
    expect(payload.personalPayment).toBe(true);
    expect(payload.link).toBeUndefined();
    expect(payload.text).toContain("[number removed]");
    expect(extracted!.fields).not.toHaveProperty("ticketUrl");
    expect(extracted).toMatchObject({ confidence: 0.8, flags: ["age_18_imagery"] });
    expect(extracted!.fields).toMatchObject({ venueName: "Pulse Club", priceFromMinor: 100_000 });
  });

  it("the flag reaches the curator: the stored text alone no longer shows it, the flag does", () => {
    const { payload } = cleanDraftForStorage(raw);
    expect(asksPersonalPayment(payload.text!)).toBe(false); // numbers are gone
    const q = { kind: "event" as const, fields: {} as EventFields, link: null, text: payload.text ?? null, posterPath: null, confidence: null, fieldEvidence: {}, readerFlags: [], submissionId: "x", cityId: null };
    expect(reasonCodes(q)).not.toContain("payment_to_personal_number");
    expect(reasonCodes({ ...q, personalPayment: payload.personalPayment })).toContain("payment_to_personal_number");
  });

  it("a business route and an official link are kept and not flagged", () => {
    const { payload, extracted } = cleanDraftForStorage({
      link: "https://venue.example/events/fx-jazz",
      text: "Pay via M-Pesa Paybill 123456, account FXJAZZ",
      readFrom: "link",
      extracted: { fields: { title: "Fx Jazz Night", ticketUrl: "https://venue.example/events/fx-jazz" }, confidence: 0.9, evidence: {}, flags: [] },
    });
    expect(payload).toEqual({ link: "https://venue.example/events/fx-jazz", text: "Pay via M-Pesa Paybill 123456, account FXJAZZ", readFrom: "link", personalPayment: false });
    expect(extracted!.fields).toMatchObject({ ticketUrl: "https://venue.example/events/fx-jazz" });
  });

  it("a draft with nothing read stores nothing extra", () => {
    expect(cleanDraftForStorage({ readFrom: "nothing", extracted: null })).toEqual({ payload: { readFrom: "nothing", personalPayment: false }, extracted: null });
  });

  it("at confirm: a number typed again is checked and taken out, for events and places", () => {
    const ev = cleanConfirmedFields("event", { title: "Fx Night", description: "Lipa kwa 0712.345.678", ticketUrl: "https://wa.me/254712345678" } as EventFields, false);
    expect(ev.personalPayment).toBe(true);
    expect(JSON.stringify(ev.kept)).not.toContain("345");
    const earlier = cleanConfirmedFields("event", { title: "Fx Night" } as EventFields, true);
    expect(earlier.personalPayment).toBe(true); // the flag from create survives
    const pl = cleanConfirmedFields("place", { name: "Fx Cafe", description: "Pay M-Pesa 0712 345 678", phone: "+254 20 123 4567" } as never, false);
    expect(pl.personalPayment).toBe(true);
    expect(JSON.stringify(pl.kept)).not.toContain("0712");
    expect((pl.kept as { phone: string }).phone).toBe("+254 20 123 4567"); // the venue's own business line
  });
});
