import { beforeEach, describe, expect, it } from "vitest";
import { editLog, handle, receiveUpload, servedFile, type Caller, type Deps, type PlaceInfo } from "../_mock/handlers";
import { resetStore } from "../_mock/state";
import type { Listing, MenuResponse, RequestResponse, Upload } from "../_lib/types";

const PLACE = "11111111-1111-4111-8111-111111111111";
const place: PlaceInfo = {
  id: PLACE, name: "Saffron Yard", category: "food", subcategory: "Indian grill", address: "Woodvale Grove", currency: "KES",
  hours: { "0": ["12:00-22:00"], "4": ["12:00-00:00"] }, status: "open", phone: "+254 000 100 214", whatsapp: "+254 000 100 214",
  website: null, instagram: null, bookingMethod: "call", priceBand: 2, pricePerHeadMinor: null, groupCapacity: null, ageLimit: null,
  description: null, lastVerified: "2026-10-01T09:00:00Z", credits: [{ source: "overture", attribution: "Overture Maps" }],
};
let now = Date.parse("2026-12-01T09:00:00Z");
const deps: Deps = { getPlace: async (id) => (id === PLACE ? place : null), now: () => now, publicBase: "/venues/mock-api" };
const owner: Caller = { userId: "u-owner", staffOf: new Map([[PLACE, "owner"]]) };
const host: Caller = { userId: "u-host", staffOf: new Map([[PLACE, "host"]]) };
const member: Caller = { userId: "u-member", staffOf: new Map() };
const q = new URLSearchParams();
const call = (name: Parameters<typeof handle>[0], c: Caller, body?: unknown, params: Record<string, string> = { placeId: PLACE }, query = q) => handle(name, params, query, body, c, deps);

beforeEach(() => {
  resetStore();
  now = Date.parse("2026-12-01T09:00:00Z");
});

describe("venue mock: who may do what", () => {
  it("refuses a member who is not on the team, for every venue route", async () => {
    for (const n of ["getVenueListing", "updateVenueListing", "getVenueMenu", "listVenueBookings", "listVenueRequests", "createVenueRequest"] as const) {
      expect((await call(n, member, {})).status, n).toBe(403);
    }
  });
  it("lets a host read but not change", async () => {
    expect((await call("getVenueListing", host)).status).toBe(200);
    expect((await call("updateVenueListing", host, { phone: "0712 345 678" })).status).toBe(403);
    expect((await call("createVenueRequest", host, { kind: "remove_event", detail: "Not our event at all." })).status).toBe(403);
  });
});

describe("venue mock: an edit publishes at once and resets the freshness date", () => {
  it("sets the venue as the source, resets lastVerified and logs who changed what", async () => {
    const before = ((await call("getVenueListing", owner)).body as { listing: Listing }).listing;
    expect(before.lastVerified).toBe("2026-10-01T09:00:00Z");
    expect(before.sources.hours?.kind).toBe("open");
    expect(before.stale).toContain("hours");
    now += 60_000;
    const r = await call("updateVenueListing", owner, { hours: { "0": ["12:00-23:00"], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] }, bookingMethod: "whatsapp" });
    expect(r.status).toBe(200);
    const after = (r.body as { listing: Listing }).listing;
    expect(after.lastVerified).toBe(new Date(now).toISOString());
    expect(after.sources.hours).toMatchObject({ kind: "venue", at: new Date(now).toISOString() });
    expect(after.fields.bookingMethod).toBe("whatsapp");
    expect(after.stale).not.toContain("hours");
    expect(editLog(PLACE)).toEqual([{ at: new Date(now).toISOString(), by: "u-owner", fields: ["hours", "bookingMethod"] }]);
  });
  it("'still right' resets the date without changing the value", async () => {
    now += 5_000;
    const r = await call("confirmVenueListing", owner, { fields: ["hours"] });
    const l = (r.body as { listing: Listing }).listing;
    expect(l.fields.hours?.["0"]).toEqual(["12:00-22:00"]);
    expect(l.lastVerified).toBe(new Date(now).toISOString());
    expect((await call("confirmVenueListing", owner, { fields: ["website"] })).status).toBe(400);
  });
  it("refuses bad values and unknown fields with plain words", async () => {
    const bad = await call("updateVenueListing", owner, { website: "saffron.co.ke" });
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).toMatch(/https:\/\//);
    expect((await call("updateVenueListing", owner, { name: "Better Name" })).status).toBe(400);
    expect((await call("updateVenueListing", owner, {})).status).toBe(400);
  });
  it("drops special days that have passed and opening-again dates on reopening", async () => {
    await call("updateVenueListing", owner, { status: "closed_temporarily", reopensOn: "2026-12-20", specialDays: [{ date: "2026-12-25", ranges: [], note: "Christmas" }] });
    const r = await call("updateVenueListing", owner, { status: "open" });
    const l = (r.body as { listing: Listing }).listing;
    expect(l.fields.reopensOn).toBeNull();
    expect(l.fields.specialDays).toHaveLength(1);
  });
});

describe("venue mock: uploads", () => {
  it("checks type and size, keeps claim documents under the claimant's folder, serves only photos", async () => {
    expect((await call("startVenueUpload", owner, { purpose: "photo", contentType: "image/gif", bytes: 10 })).status).toBe(400);
    expect((await call("startVenueUpload", owner, { purpose: "photo", contentType: "image/png", bytes: 9 * 1024 * 1024 })).status).toBe(400);
    const doc = (await handle("startClaimUpload", {}, q, { purpose: "claim_document", contentType: "application/pdf", bytes: 4 }, member, deps)).body as Upload;
    expect(doc.path.startsWith("u-member/")).toBe(true);
    expect(receiveUpload(doc.uploadUrl.split("/").pop()!, "application/pdf", Buffer.from("%PDF")).status).toBe(200);
    expect(servedFile(doc.path)).toBeNull();
    const ph = (await call("startVenueUpload", owner, { purpose: "photo", contentType: "image/png", bytes: 3 })).body as Upload;
    const token = ph.uploadUrl.split("/").pop()!;
    expect(receiveUpload(token, "image/jpeg", Buffer.from("abc")).status).toBe(400);
    expect(receiveUpload(token, "image/png", Buffer.from("abcd")).status).toBe(400);
    expect(receiveUpload(token, "image/png", Buffer.from("abc")).status).toBe(200);
    expect(receiveUpload(token, "image/png", Buffer.from("abc")).status).toBe(410);
    expect(servedFile(ph.path)?.contentType).toBe("image/png");
    const added = await call("addVenuePhotos", owner, { paths: [ph.path] });
    expect(added.status).toBe(201);
    // Another person's upload cannot be attached.
    const other: Caller = { userId: "u-other", staffOf: new Map([[PLACE, "manager"]]) };
    expect((await call("addVenuePhotos", other, { paths: [doc.path] })).status).toBe(400);
  });
});

describe("venue mock: menu (G4)", () => {
  it("reads a menu, then refuses to drop a risk the menu text gave", async () => {
    const r = await call("startMenuExtraction", owner, { link: "https://saffron.example.co.ke/menu" });
    expect(r.status).toBe(201);
    const id = (r.body as { draft: { id: string; status: string } }).draft.id;
    expect((r.body as { draft: { status: string } }).draft.status).toBe("reading");
    now += 3000;
    const ready = ((await call("getMenuExtraction", owner, undefined, { placeId: PLACE, draftId: id })).body as { draft: { status: string; items: Array<{ name: string; mayContain: string[] }> } }).draft;
    expect(ready.status).toBe("ready");
    const risky = ready.items.find((i) => i.mayContain.length)!;
    expect(risky).toBeTruthy();
    const items = ready.items.map((i) => ({ name: i.name, section: null, priceMinor: null, dietLabels: [], allergens: [], mayContain: i === risky ? [] : i.mayContain, allergensConfirmed: false }));
    const refused = await call("publishVenueMenu", owner, { items, fromDraftId: id });
    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.body)).toMatch(/can't be removed/);
    items[ready.items.indexOf(risky)]!.mayContain = risky.mayContain;
    const ok = await call("publishVenueMenu", owner, { items, fromDraftId: id });
    expect(ok.status).toBe(200);
    expect((ok.body as MenuResponse).menu!.items).toHaveLength(ready.items.length);
    expect((ok.body as MenuResponse).menu!.confirmedAt).toBeNull();
  });
  it("refuses allergens on a dish that is not ticked as checked", async () => {
    const r = await call("publishVenueMenu", owner, { items: [{ name: "Kulfi", section: null, priceMinor: 45000, dietLabels: [], allergens: ["dairy"], mayContain: [], allergensConfirmed: false }] });
    expect(r.status).toBe(400);
  });
});

describe("venue mock: bookings and requests", () => {
  it("splits upcoming and past", async () => {
    const up = (await call("listVenueBookings", owner, undefined, { placeId: PLACE }, new URLSearchParams("when=upcoming"))).body as { bookings: Array<{ slot: string }> };
    const past = (await call("listVenueBookings", owner, undefined, { placeId: PLACE }, new URLSearchParams("when=past"))).body as { bookings: Array<{ slot: string }> };
    expect(up.bookings.length).toBe(5);
    expect(past.bookings.length).toBe(5);
    expect(up.bookings.every((b) => Date.parse(b.slot) >= now - 3 * 3600_000)).toBe(true);
  });
  it("a remove-or-correct request is due 24 hours after it arrives", async () => {
    const r = await call("createVenueRequest", owner, { kind: "remove_event", detail: "The Saturday quiz isn't ours." });
    expect(r.status).toBe(201);
    const req = (r.body as RequestResponse).request;
    expect(Date.parse(req.dueAt) - Date.parse(req.receivedAt)).toBe(24 * 3600_000);
    expect((await call("createVenueRequest", owner, { kind: "remove_event", detail: "short" })).status).toBe(400);
    expect((await call("createVenueRequest", owner, { kind: "nuke", detail: "Something long enough." })).status).toBe(400);
  });
});
