/**
 * The venue page mirrors B22's and B30's routes as types (apps/web has no zod). This test reads their
 * real contracts and fails when a mirrored route moves or a shape the page sends or reads no longer
 * parses. Imports from apps/api resolve zod from there.
 */
import { describe, expect, it } from "vitest";
import * as takes from "../../../../api/src/modules/takes/contract";
import * as venue from "../../../../api/src/modules/venue/contract";
import * as wa from "../../../../api/src/modules/whatsapp/contract";
import { OPTIN_WORDING_VERSION, VENUE_TERMS_VERSION } from "../_lib/config";
import { venueRoutes, type VenueRouteName } from "../_lib/routes";
import type { ClaimResponse, ConfirmListingBody, CreateReportBody, ListingFieldName, ListingFields, ListingResponse, PutVenueWhatsappBody, StartClaimBody, TakeList, UpdateListingBody, VenueWhatsappResponse } from "../_lib/types";

const U = "11111111-1111-4111-8111-111111111111";
const T = "2026-12-01T09:00:00.000Z";

describe("mirrored routes match the API's contracts", () => {
  const real: Record<string, { method: string; path: string; access: string }> = { ...wa.whatsappRoutes, ...takes.takeRoutes, ...venue.venueListingRoutes };
  for (const [name, def] of Object.entries(venueRoutes) as [VenueRouteName, (typeof venueRoutes)[VenueRouteName]][]) {
    if (def.backend !== "live") continue;
    it(`${name} (${def.owner})`, () => {
      const r = real[name];
      expect(r, `${name} is gone from ${def.owner}'s contract`).toBeTruthy();
      expect({ method: def.method, path: def.path, access: def.access }).toEqual({ method: r!.method, path: r!.path, access: r!.access });
    });
  }
  it("no pending route clashes with a route that already exists", () => {
    const live = new Set(Object.values({ ...wa.whatsappRoutes, ...takes.takeRoutes, ...venue.venueListingRoutes }).map((r) => `${r.method} ${r.path}`));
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
    const b: PutVenueWhatsappBody = { whatsappNumber: "0712 345 678", termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true };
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

describe("the listing (ps2010) matches the API's venue contract", () => {
  const fields: ListingFields = {
    hours: { "0": ["12:00-22:30"], "1": [], "2": [], "3": [], "4": ["12:00-15:00", "18:00-02:00"], "5": [], "6": [] },
    specialDays: [{ date: "2026-12-25", ranges: [], note: "Christmas" }],
    status: "closed_temporarily", reopensOn: "2027-01-05", phone: "0712 345 678", whatsapp: null, website: "https://saffron.example.co.ke/",
    instagram: "@saffronyard", bookingMethod: "whatsapp", priceBand: 2, pricePerHeadMinor: 180000, groupCapacity: 40, ageLimit: null,
    description: "Grill and garden bar.", tags: ["rooftop"], parkingNote: null, securityNote: null,
  };

  it("the page's field list is the API's", () => {
    expect(Object.keys(fields).sort()).toEqual([...venue.LISTING_FIELDS].sort());
    expect(Object.keys(venue.ListingFields.shape).sort()).toEqual([...venue.LISTING_FIELDS].sort());
  });

  it("an edit, a clear and a 'still right' the page sends parse", () => {
    const edit: UpdateListingBody = fields;
    expect(venue.UpdateListingBody.safeParse(edit).success).toBe(true);
    const clear: UpdateListingBody = { phone: null, hours: null, tags: [], specialDays: [] };
    expect(venue.UpdateListingBody.safeParse(clear).success).toBe(true);
    const still: ConfirmListingBody = { fields: ["hours", "status"] satisfies ListingFieldName[] };
    expect(venue.ConfirmListingBody.safeParse(still).success).toBe(true);
    expect(venue.UpdateListingBody.safeParse({ name: "Better Name" }).success).toBe(false);
  });

  it("a listing answer the page reads parses unchanged", () => {
    const sample: ListingResponse = {
      listing: {
        placeId: U, name: "Saffron Yard", category: "food", subcategory: null, address: null, areaName: "Westlands", currency: "KES", role: "owner",
        fields: { ...fields, phone: "0712345678", instagram: "saffronyard" },
        sources: { hours: { kind: "venue", label: "You", at: T }, website: { kind: "open", label: "OpenStreetMap", at: T } },
        photos: [], tagOptions: [{ slug: "rooftop", label: "Rooftop", group: "setting" }], lastVerified: T, websiteOnPage: false, stale: ["status"],
        menu: { items: 0, confirmed: 0, updatedAt: null },
      },
    };
    expect(venue.ListingResponse.parse(sample)).toEqual(sample);
  });
});
