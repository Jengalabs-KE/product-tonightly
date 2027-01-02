/**
 * The venue listing's own rules, with no database (ps2010): field checks, how values are stored,
 * how a source is shown, and the route table entries. Run alone with TEST_DB_REUSE=1.
 */
import { describe, expect, it } from "vitest";
import { ConfirmListingBody, LISTING_FIELDS, ListingResponse, UpdateListingBody, venueListingRoutes } from "../src/modules/venue/contract";
import { checkListing, specialsOf, FIELD_MAP, fieldOfStored, fieldSourceOf, isEmpty, staleFields, storedValues, weekOf } from "../src/modules/venue/rules";

const TODAY = "2026-12-08";
const TAGS = ["rooftop", "live-music", "outdoor-seating"];
const check = (b: unknown) => checkListing(b, TODAY, TAGS);
const errorsOf = (b: unknown) => {
  const r = check(b);
  return r.ok ? {} : r.errors;
};

describe("field checks", () => {
  it("accepts a full, good edit", () => {
    const r = check({
      hours: { "0": ["12:00-22:30"], "4": ["12:00-15:00", "18:00-02:00"] },
      specialDays: [{ date: "2026-12-25", ranges: [], note: "Closed for Christmas" }],
      status: "closed_temporarily",
      reopensOn: "2027-01-05",
      phone: "0712 345 678",
      whatsapp: "+254 712 345 678",
      website: "https://saffron.example.co.ke/",
      instagram: "@SaffronYard",
      bookingMethod: "whatsapp",
      priceBand: 2,
      pricePerHeadMinor: 180000,
      groupCapacity: 40,
      ageLimit: 18,
      description: "Grill and garden bar.",
      tags: ["rooftop"],
      parkingNote: "Parking behind the building.",
      securityNote: "Guard at the gate.",
    });
    expect(r.ok).toBe(true);
  });

  it("rejects bad hours", () => {
    expect(errorsOf({ hours: { "0": ["25:00-22:00"] } }).hours).toBeTruthy();
    expect(errorsOf({ hours: { "0": ["12:00-12:00"] } }).hours).toBeTruthy(); // opens and closes at once
    expect(errorsOf({ hours: { "0": ["12-22"] } }).hours).toBeTruthy();
    expect(errorsOf({ hours: { "0": ["08:00-10:00", "11:00-12:00", "13:00-14:00", "15:00-16:00"] } }).hours).toBeTruthy(); // 4 a day
    expect(errorsOf({ hours: { "7": ["12:00-22:00"] } }).hours).toBeTruthy(); // no day 7
    expect(errorsOf({ hours: ["12:00-22:00"] }).hours).toBeTruthy();
    expect(errorsOf({ hours: { "0": "12:00-22:00" } }).hours).toBeTruthy();
    expect(check({ hours: null }).ok).toBe(true); // cleared
  });

  it("rejects special days in the past, twice, or with bad times", () => {
    expect(errorsOf({ specialDays: [{ date: "2026-12-01", ranges: [], note: null }] }).specialDays).toMatch(/passed/);
    expect(errorsOf({ specialDays: [{ date: "2026-12-24", ranges: [], note: null }, { date: "2026-12-24", ranges: [], note: null }] }).specialDays).toMatch(/twice/);
    expect(errorsOf({ specialDays: [{ date: "2026-02-30", ranges: [], note: null }] }).specialDays).toBeTruthy();
    expect(errorsOf({ specialDays: [{ date: "2026-12-24", ranges: ["9-5"], note: null }] }).specialDays).toBeTruthy();
    expect(errorsOf({ specialDays: [{ date: "2026-12-24", ranges: [], note: "x".repeat(81) }] }).specialDays).toBeTruthy();
  });

  it("rejects links that are not https", () => {
    expect(errorsOf({ website: "http://saffron.example.co.ke" }).website).toMatch(/https/);
    expect(errorsOf({ website: "saffron.example.co.ke" }).website).toBeTruthy();
    expect(errorsOf({ website: "javascript:alert(1)" }).website).toBeTruthy();
    expect(errorsOf({ website: "https://localhost/" }).website).toBeTruthy();
    expect(errorsOf({ website: "https://user:pw@saffron.example.co.ke/" }).website).toBeTruthy();
    expect(check({ website: "https://saffron.example.co.ke/menu" }).ok).toBe(true);
  });

  it("rejects over-long text", () => {
    expect(errorsOf({ description: "a".repeat(601) }).description).toMatch(/600/);
    expect(errorsOf({ parkingNote: "a".repeat(201) }).parkingNote).toMatch(/200/);
    expect(errorsOf({ securityNote: "a".repeat(201) }).securityNote).toMatch(/200/);
    expect(errorsOf({ description: "a".repeat(2001) }).description).toBeTruthy(); // past the body cap: a type error
    expect(check({ description: "a".repeat(600) }).ok).toBe(true);
  });

  it("keeps phone numbers out of the description", () => {
    expect(errorsOf({ description: "Call 0712 345 678 to book" }).description).toMatch(/contact fields/);
  });

  it("rejects bad phone numbers and handles", () => {
    expect(errorsOf({ phone: "call us" }).phone).toBeTruthy();
    expect(errorsOf({ phone: "12345" }).phone).toBeTruthy();
    expect(errorsOf({ whatsapp: "+254 712 345 678 ext 9" }).whatsapp).toBeTruthy();
    expect(errorsOf({ instagram: "saffron yard" }).instagram).toBeTruthy();
    expect(errorsOf({ instagram: "https://instagram.com/x" }).instagram).toBeTruthy();
  });

  it("rejects unknown fields, wrong types and an empty edit", () => {
    expect(errorsOf({ name: "New name" }).body).toMatch(/Unknown field: name/);
    expect(errorsOf({ claimed_by: "x" }).body).toMatch(/Unknown field/);
    expect(errorsOf({ listingStatus: "live" }).body).toMatch(/Unknown field/);
    expect(errorsOf({ priceBand: "2" }).priceBand).toBeTruthy();
    expect(errorsOf({ tags: "rooftop" }).tags).toBeTruthy();
    expect(errorsOf({}).body).toMatch(/Nothing/);
    expect(errorsOf(null).body).toBeTruthy();
    expect(errorsOf([1]).body).toBeTruthy();
    expect(UpdateListingBody.safeParse({ name: "x" }).success).toBe(false);
  });

  it("checks numbers, status, booking method and tags", () => {
    expect(errorsOf({ priceBand: 5 }).priceBand).toBeTruthy();
    expect(errorsOf({ priceBand: 1.5 }).priceBand).toBeTruthy();
    expect(errorsOf({ groupCapacity: 1 }).groupCapacity).toBeTruthy();
    expect(errorsOf({ groupCapacity: 2001 }).groupCapacity).toBeTruthy();
    expect(errorsOf({ ageLimit: 26 }).ageLimit).toBeTruthy();
    expect(errorsOf({ pricePerHeadMinor: 0 }).pricePerHeadMinor).toBeTruthy();
    expect(errorsOf({ status: "closed_permanently" }).status).toMatch(/request/);
    expect(errorsOf({ reopensOn: "2026-12-01" }).reopensOn).toMatch(/passed/);
    expect(errorsOf({ bookingMethod: "pigeon" }).bookingMethod).toBeTruthy();
    expect(errorsOf({ tags: ["made-up"] }).tags).toMatch(/not on our list/);
    expect(errorsOf({ tags: Array.from({ length: 16 }, () => "rooftop") }).tags).toMatch(/15/);
  });
});

describe("stored values", () => {
  it("trims, clears blanks, fills the week and drops a reopening day when open again", () => {
    const v = storedValues({
      hours: { "1": ["12:00-22:00"] }, instagram: " @SaffronYard ", phone: "0712 345-678", description: "   ",
      tags: ["rooftop", "rooftop", "live-music"], status: "open", specialDays: [],
    });
    expect(v.get("hours")).toEqual({ "0": [], "1": ["12:00-22:00"], "2": [], "3": [], "4": [], "5": [], "6": [] });
    expect(v.get("instagram")).toBe("saffronyard");
    expect(v.get("phone")).toBe("0712345678");
    expect(v.get("description")).toBeNull(); // blank: cleared, the next source shows again
    expect(v.get("tags")).toEqual(["live-music", "rooftop"]);
    expect(v.get("specialDays")).toBeNull();
    expect(v.has("reopensOn") && v.get("reopensOn")).toBeNull();
  });

  it("an empty week clears the hours", () => {
    expect(storedValues({ hours: { "0": [] } }).get("hours")).toBeNull();
    expect(storedValues({ hours: null }).get("hours")).toBeNull();
  });

  it("every listing field has one stored field, and listing data never reaches name, category or location", () => {
    const stored = LISTING_FIELDS.map((f) => FIELD_MAP[f].field);
    expect(new Set(stored).size).toBe(stored.length);
    for (const s of stored) expect(s).toMatch(/^[a-z_]+$/);
    for (const s of ["name", "category", "location", "listing_status", "claimed_by"]) expect(stored).not.toContain(s);
    for (const f of LISTING_FIELDS) expect(fieldOfStored(FIELD_MAP[f].field)).toBe(f);
  });
});

describe("sources and freshness", () => {
  it("the venue's answer is shown as yours; others by name", () => {
    expect(fieldSourceOf({ licenceClass: "venue", name: "Claimed venues" }, null)).toEqual({ kind: "venue", label: "You", at: null });
    expect(fieldSourceOf({ licenceClass: "partner", name: "Example Partner" }, "2026-12-01T00:00:00.000Z")).toEqual({ kind: "partner", label: "Example Partner", at: "2026-12-01T00:00:00.000Z" });
    expect(fieldSourceOf({ licenceClass: "open", name: "OpenStreetMap" }, null).kind).toBe("open");
  });

  it("hours go stale after 30 days, open or closed after 60", () => {
    const now = Date.parse("2026-12-08T09:00:00Z");
    const daysAgo = (n: number) => new Date(now - n * 86_400_000).toISOString();
    expect(staleFields({ hours: daysAgo(31), status: daysAgo(10) }, true, now)).toEqual(["hours"]);
    expect(staleFields({ hours: daysAgo(29), status: daysAgo(61) }, true, now)).toEqual(["status"]);
    expect(staleFields({}, false, now)).toEqual(["status"]);
  });

  it("isEmpty and weekOf", () => {
    expect(isEmpty(null) && isEmpty([]) && isEmpty("  ")).toBe(true);
    expect(isEmpty(0)).toBe(false);
    expect(weekOf({ "0": ["12:00-22:00", "bad"] })).toEqual({ "0": ["12:00-22:00"], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] });
    expect(weekOf({})).toBeNull();
  });
});

describe("contract", () => {
  it("the three routes, for members, at the venue page's paths", () => {
    expect(Object.fromEntries(Object.entries(venueListingRoutes).map(([n, d]) => [n, `${d.method} ${d.path} ${d.access}`]))).toEqual({
      getVenueListing: "GET /venues/:placeId/listing member",
      updateVenueListing: "PATCH /venues/:placeId/listing member",
      confirmVenueListing: "POST /venues/:placeId/listing/confirm member",
    });
  });

  it("confirm names known fields only", () => {
    expect(ConfirmListingBody.safeParse({ fields: ["hours"] }).success).toBe(true);
    expect(ConfirmListingBody.safeParse({ fields: [] }).success).toBe(false);
    expect(ConfirmListingBody.safeParse({ fields: ["name"] }).success).toBe(false);
  });

  it("an answer with all fields parses", () => {
    const U = "11111111-1111-4111-8111-111111111111";
    const sample = {
      listing: {
        placeId: U, name: "Test Grill", category: "food", subcategory: null, address: null, areaName: "Westlands", currency: "KES", role: "owner",
        fields: {
          hours: { "0": ["12:00-22:00"], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] }, specialDays: [], status: "open", reopensOn: null,
          phone: null, whatsapp: null, website: null, instagram: null, bookingMethod: null, priceBand: null, pricePerHeadMinor: null,
          groupCapacity: null, ageLimit: null, description: null, tags: [], parkingNote: null, securityNote: null,
        },
        sources: { hours: { kind: "venue", label: "You", at: "2026-12-08T09:00:00.000Z" } },
        photos: [], tagOptions: [{ slug: "rooftop", label: "Rooftop", group: "setting" }], lastVerified: null, websiteOnPage: false, stale: ["status"],
        menu: { items: 0, confirmed: 0, updatedAt: null },
      },
    };
    expect(ListingResponse.parse(sample)).toEqual(sample);
  });
});

describe("special days and the week are stored apart (ps2010 fix2)", () => {
  const DAYS = { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] };
  const closed = { date: "2026-12-25", ranges: [] as string[], note: "Closed for Christmas" };

  it("special days are stored in the page's shape, sorted, in their own field; the week is not touched", () => {
    const v = storedValues({ specialDays: [{ date: "2026-12-31", ranges: ["18:00-02:00"], note: null }, closed] });
    expect([...v.keys()]).toEqual(["specialDays"]); // no hours value is made from special days alone
    expect(v.get("specialDays")).toEqual([{ date: "2026-12-25", ranges: [], note: "Closed for Christmas" }, { date: "2026-12-31", ranges: ["18:00-02:00"], note: null }]);
    expect(FIELD_MAP.specialDays).toEqual({ field: "special_days", column: false });
  });

  it("an empty list clears the special days; an all-closed week clears the venue's week and nothing else", () => {
    expect(storedValues({ specialDays: [] }).get("specialDays")).toBeNull();
    const v = storedValues({ hours: DAYS });
    expect([...v.keys()]).toEqual(["hours"]);
    expect(v.get("hours")).toBeNull(); // the venue's row goes; another source's week shows again
  });

  it("a week saved with special days carries no special key (the database adds them)", () => {
    const v = storedValues({ hours: { ...DAYS, "0": ["12:00-22:00"] }, specialDays: [closed] });
    expect(Object.keys(v.get("hours") as object).sort()).toEqual(["0", "1", "2", "3", "4", "5", "6"]);
  });

  it("the read gives special days in the page's shape and reads the week from either shape", () => {
    const served = { mon: [["12:00", "22:00"]], special: [{ date: "2026-12-26", ranges: [["10:00", "14:00"]] }, { date: "2026-12-01", ranges: [] }] };
    expect(specialsOf(served, TODAY)).toEqual([{ date: "2026-12-26", ranges: ["10:00-14:00"], note: null }]);
    expect(weekOf(served)?.["0"]).toEqual(["12:00-22:00"]);
    expect(weekOf({ special: [] })).toBeNull();
  });
});
