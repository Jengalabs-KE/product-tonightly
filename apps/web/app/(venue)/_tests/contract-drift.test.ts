/**
 * The venue page mirrors B22's and B30's routes as types (apps/web has no zod). This test reads their
 * real contracts and fails when a mirrored route moves or a shape the page sends or reads no longer
 * parses. Imports from apps/api resolve zod from there.
 */
import { describe, expect, it } from "vitest";
import * as takes from "../../../../api/src/modules/takes/contract";
import * as wa from "../../../../api/src/modules/whatsapp/contract";
import * as b44 from "../../../../../packages/contracts/src/venues";
import { OPTIN_WORDING_VERSION, VENUE_TERMS_VERSION } from "../_lib/config";
import { venueRoutes, type VenueRouteName } from "../_lib/routes";
import type * as VT from "../_lib/types";
import type { ClaimResponse, CreateReportBody, PutVenueWhatsappBody, StartClaimBody, TakeList, VenueWhatsappResponse } from "../_lib/types";

const U = "11111111-1111-4111-8111-111111111111";
const T = "2026-12-01T09:00:00.000Z";

describe("mirrored routes match the API's contracts", () => {
  const real: Record<string, { method: string; path: string; access: string }> = { ...wa.whatsappRoutes, ...takes.takeRoutes, ...b44.venueRoutes };
  for (const [name, def] of Object.entries(venueRoutes) as [VenueRouteName, (typeof venueRoutes)[VenueRouteName]][]) {
    if (def.backend !== "live") continue;
    it(`${name} (${def.owner})`, () => {
      const r = real[name];
      expect(r, `${name} is gone from ${def.owner}'s contract`).toBeTruthy();
      expect({ method: def.method, path: def.path, access: def.access }).toEqual({ method: r!.method, path: r!.path, access: r!.access });
    });
  }
  it("every B44v route in the API's table is on the page's table", () => {
    for (const name of Object.keys(b44.venueRoutes)) expect(venueRoutes[name as VenueRouteName]?.owner, name).toBe("B44v");
  });
  it("no pending route clashes with a route that already exists", () => {
    const live = new Set(Object.values({ ...wa.whatsappRoutes, ...takes.takeRoutes }).map((r) => `${r.method} ${r.path}`));
    for (const [n, d] of Object.entries(venueRoutes)) if (d.backend === "pending") expect(live.has(`${d.method} ${d.path}`), n).toBe(false);
  });
});

describe("shapes the page sends parse with the API's schemas", () => {
  it("a claim by code with the opt-in, by link, and by documents", () => {
    const code: StartClaimBody = { placeId: U, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true };
    expect(wa.StartClaimBody.safeParse(code).success).toBe(true);
    const link: StartClaimBody = { placeId: U, method: "site_link", role: "manager", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: false, siteLink: "https://saffron.example.co.ke/about" };
    expect(wa.StartClaimBody.safeParse(link).success).toBe(true);
    const docs: StartClaimBody = { placeId: U, method: "documents", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: false, documentPaths: [`${U}/22222222-2222-4222-8222-222222222222.pdf`] };
    expect(wa.StartClaimBody.safeParse(docs).success).toBe(true);
  });
  it("the opt-in", () => {
    const b: PutVenueWhatsappBody = { whatsappNumber: "0712 345 678", termsVersion: VENUE_TERMS_VERSION, agree: true };
    expect(wa.PutVenueWhatsappBody.safeParse(b).success).toBe(true);
    expect(OPTIN_WORDING_VERSION).toBe("V-OPT-1");
  });
  it("a reply and a report", () => {
    expect(takes.PutReplyBody.safeParse({ body: "Thanks for coming." }).success).toBe(true);
    const rep: CreateReportBody = { targetType: "take", targetId: U, reason: "venue_dispute", note: "Not here that night." };
    expect(takes.CreateReportBody.safeParse(rep).success).toBe(true);
  });
});

describe("answers the page reads match its types", () => {
  it("a claim answer", () => {
    const sample: ClaimResponse = {
      claim: { id: U, placeId: U, placeName: "Saffron Yard", method: "code", role: "owner", status: "pending", whatsappBookings: true, createdAt: T, verifiedAt: null },
      whatsappCode: { code: "K7Q2XA", link: "https://wa.me/15550100099?text=CLAIM%20K7Q2XA", numberEndsWith: "0214", expiresAt: T },
    };
    expect(wa.ClaimResponse.parse(sample)).toEqual(sample);
  });
  it("an opt-in answer", () => {
    const sample: VenueWhatsappResponse = { whatsapp: { state: "pending", numberEndsWith: "0214", optedInAt: null, how: null, confirm: { code: "K7Q2XA", link: "https://wa.me/1?text=CLAIM%20K7Q2XA", numberEndsWith: "0214", expiresAt: T } } };
    expect(wa.VenueWhatsappResponse.parse(sample)).toEqual(sample);
  });
  it("every field the Takes page reads is in B30's Take", () => {
    const keys = Object.keys(takes.Take.shape);
    const read: Array<keyof TakeList["takes"][number]> = ["id", "target", "author", "formerUser", "mine", "overall", "criteria", "text", "tags", "verification", "isSafetyReport", "status", "reply", "createdAt", "editedAt"];
    for (const k of read) expect(keys, k).toContain(k);
    expect(Object.keys(takes.VenueReply.shape).sort()).toEqual(["body", "createdAt", "editableUntil", "id", "placeId", "takeId", "updatedAt"]);
  });
});

describe("B44v: what the page sends parses, and what the API answers fits the page's types", () => {
  const D = "2099-12-24";
  it("a listing edit, a still-right, an upload, photos, a reading, a menu and a request", () => {
    const edit: VT.UpdateListingBody = {
      hours: { "0": ["12:00-22:30"], "1": [], "2": [], "3": [], "4": [], "5": ["12:00-23:00", "00:00-01:30"], "6": [] },
      specialDays: [{ date: D, ranges: [], note: "Christmas Eve" }],
      status: "closed_temporarily", reopensOn: D, phone: "0712 345 678", whatsapp: null, website: "https://saffron.example.co.ke",
      instagram: "@saffronyard", bookingMethod: "whatsapp", priceBand: 3, pricePerHeadMinor: 180000, groupCapacity: 40, ageLimit: 18,
      description: "Garden grill.", tags: ["dinner"], parkingNote: "Back gate.", securityNote: null,
    };
    expect(b44.UpdateListingBody.safeParse(edit).success).toBe(true);
    const confirm: VT.ConfirmListingBody = { fields: ["hours", "status"] };
    expect(b44.ConfirmListingBody.safeParse(confirm).success).toBe(true);
    const up: VT.StartUploadBody = { purpose: "photo", contentType: "image/jpeg", bytes: 12000 };
    expect(b44.StartUploadBody.safeParse(up).success).toBe(true);
    const photos: VT.AddPhotosBody = { paths: [`${U}/${U}.jpg`] };
    expect(b44.AddPhotosBody.safeParse(photos).success).toBe(true);
    const read: VT.StartExtractionBody = { link: "https://saffron.example.co.ke/menu" };
    expect(b44.StartExtractionBody.safeParse(read).success).toBe(true);
    const menu: VT.PublishMenuBody = { fromDraftId: U, items: [{ id: U, name: "Satay", section: "Starters", priceMinor: 95000, dietLabels: [], allergens: ["peanut"], mayContain: ["peanut"], allergensConfirmed: true }] };
    expect(b44.PublishMenuBody.safeParse(menu).success).toBe(true);
    const req: VT.CreateRequestBody = { kind: "remove_photo", detail: "Please remove the old photo.", link: "https://example.org/p.jpg" };
    expect(b44.CreateRequestBody.safeParse(req).success).toBe(true);
  });
  it("the listing, the menu, bookings, requests and the change log", () => {
    const listing: VT.ListingResponse = { listing: {
      placeId: U, name: "Saffron Yard", category: "food", subcategory: null, address: null, areaName: "Westlands", currency: "KES", role: "host",
      fields: { hours: null, specialDays: [], status: "open", reopensOn: null, phone: null, whatsapp: null, website: null, instagram: null, bookingMethod: null,
        priceBand: null, pricePerHeadMinor: null, groupCapacity: null, ageLimit: null, description: null, tags: [], parkingNote: null, securityNote: null },
      sources: { phone: { kind: "venue", label: "You", at: T } }, photos: [{ id: U, url: "https://x.example/p.jpg", origin: "venue", credit: null, createdAt: T }],
      tagOptions: [{ slug: "dinner", label: "Dinner", group: "time" }], lastVerified: T, stale: ["hours"], menu: { items: 0, confirmed: 0, updatedAt: null },
    } };
    expect(b44.ListingResponse.parse(listing)).toEqual(listing);
    const menu: VT.MenuResponse = { menu: { id: U, source: "venue_upload", updatedAt: T, confirmedAt: null, items: [{ id: U, name: "Satay", section: null, priceMinor: null, dietLabels: [], allergens: [], mayContain: ["peanut"], mayContainFromMenu: ["peanut"], allergensConfirmed: false }] },
      draft: { id: U, status: "ready", readFrom: { kind: "upload", files: 2 }, items: [{ key: "0", name: "Satay", section: null, priceMinor: 95000, confidence: 0.7, dietLabels: [], mayContain: ["peanut"], note: null }], failure: null, createdAt: T } };
    expect(b44.MenuResponse.parse(menu)).toEqual(menu);
    const bookings: VT.BookingList = { bookings: [{ id: U, code: "TNL-AB12", state: "confirmed", slot: T, partySize: 4, tableName: "Achieng", route: "whatsapp", requestedAt: T }], nextBefore: null };
    expect(b44.BookingList.parse(bookings)).toEqual(bookings);
    const reqs: VT.RequestList = { requests: [{ id: U, kind: "end_claim", detail: "We sold the venue.", state: "received", receivedAt: T, dueAt: T, decisionReason: null }] };
    expect(b44.RequestList.parse(reqs)).toEqual(reqs);
    const changes: VT.VenueChangeList = { changes: [{ at: T, by: "Achieng", action: "listing", fields: ["phone"] }] };
    expect(b44.VenueChangeList.parse(changes)).toEqual(changes);
    const mine: VT.MyVenueList = { venues: [{ placeId: U, name: "Saffron Yard", areaName: null, category: "food", role: "owner" }] };
    expect(b44.MyVenueList.parse(mine)).toEqual(mine);
    const upload: VT.Upload = { uploadUrl: "https://x.example/u", method: "PUT", headers: { "content-type": "image/jpeg" }, path: "a/b.jpg", expiresAt: T };
    expect(b44.Upload.parse(upload)).toEqual(upload);
  });
});
