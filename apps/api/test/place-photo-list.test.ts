/** ps204: the place photo list, without a database. Order, cap, credit, and who is left out. */
import { describe, expect, it } from "vitest";
import { creditFor, PLACE_PHOTO_CAP, placePhotoList, signPhotoList, takePhotoEligible, venuePhotoEligible, type TakePhotoRow, type VenuePhotoRow } from "../src/modules/places/photo-list";
import { venuePhotoPathOk } from "../src/modules/places/photos";

const NOW = new Date("2026-12-09T18:00:00Z");
const PLACE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
/** The address staff checked; the website photos below come from it. */
const SITE = "https://www.venue.example/";
const AUTHOR = "99999999-9999-4999-8999-999999999999";
const days = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
let seq = 0;
const id = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

const venue = (over: Partial<VenuePhotoRow> = {}): VenuePhotoRow => ({
  id: id(), origin: "venue", storagePath: `${PLACE}/${id()}.jpg`, consentKind: "venue_upload", consentAt: days(1),
  pageUrl: null, removedAt: null, createdAt: days(1), sourceReadable: true, ...over,
});
const site = (over: Partial<VenuePhotoRow> = {}) => venue({ consentKind: "venue_site_written", pageUrl: "https://venue.example/gallery", ...over });
const take = (over: Partial<TakePhotoRow> = {}): TakePhotoRow => ({
  id: id(), copyPath: `${PLACE}/${id()}.jpg`, shareConsent: true, takeStatus: "live", takeDeletedAt: null, takePublic: true,
  formerUser: false, takeCreatedAt: days(2), mediaCreatedAt: days(2), ...over,
});

describe("the place photo list (ps204)", () => {
  it("orders venue uploads, then website photos with consent, then Take photos, newest first in each", () => {
    const t1 = take({ takeCreatedAt: days(10) });
    const t2 = take({ takeCreatedAt: days(3) });
    const s1 = site({ createdAt: days(5) });
    const v1 = venue({ createdAt: days(20) });
    const v2 = venue({ createdAt: days(2) });
    const list = placePhotoList({ venueName: "Test Grill", website: SITE, venue: [s1, v1, v2], takes: [t1, t2], now: NOW });
    expect(list.map((p) => p.id)).toEqual([v2.id, v1.id, s1.id, t2.id, t1.id]);
    expect(list.map((p) => p.kind)).toEqual(["venue", "venue", "venue_site", "take", "take"]);
    expect(list.map((p) => p.bucket)).toEqual(["place-photos", "place-photos", "place-photos", "takes", "takes"]);
    expect(list[2]!.pageUrl).toBe("https://venue.example/gallery");
  });

  it("a photo credited to a website is left out when that website was not checked, or is another one (pxl6r)", () => {
    const list = (website: string | null) => placePhotoList({ venueName: "Test Grill", website, venue: [venue(), site()], takes: [], now: NOW }).map((p) => p.kind);
    expect(list(SITE)).toEqual(["venue", "venue_site"]);
    expect(list(null)).toEqual(["venue"]);
    expect(list("https://venue.example.other.example/")).toEqual(["venue"]);
    expect(list("no address")).toEqual(["venue"]);
  });

  it("caps the list at a small fixed number, venue photos first", () => {
    const vs = Array.from({ length: 4 }, (_, i) => venue({ createdAt: days(i) }));
    const ts = Array.from({ length: 10 }, (_, i) => take({ takeCreatedAt: days(i) }));
    const list = placePhotoList({ venueName: "Test Grill", website: SITE, venue: vs, takes: ts, now: NOW });
    expect(PLACE_PHOTO_CAP).toBe(6);
    expect(list).toHaveLength(PLACE_PHOTO_CAP);
    expect(list.slice(0, 4).every((p) => p.kind === "venue")).toBe(true);
    expect(placePhotoList({ venueName: "X", website: SITE, venue: vs, takes: ts, now: NOW, cap: 2 })).toHaveLength(2);
  });

  it("credits the venue, its website or a Take, and never a person", () => {
    const list = placePhotoList({ venueName: "Test Grill", website: SITE, venue: [venue(), site()], takes: [take()], now: NOW });
    expect(list.map((p) => p.credit)).toEqual(["Test Grill", "Test Grill website", "From a Take"]);
    // Nothing in the list names or points at the Take's author: the path is the place-page copy.
    expect(JSON.stringify(list)).not.toContain(AUTHOR);
    expect(list[2]!.path.startsWith(`${PLACE}/`)).toBe(true);
    for (const p of list) expect(Object.keys(p).sort()).toEqual(["bucket", "credit", "id", "kind", "pageUrl", "path"]);
    expect(creditFor("venue", "  ")).toBe("The venue");
  });

  it("leaves out Take photos without consent (or its copy), from removed, hidden, deleted or non-public Takes, of former users, or older than 90 days", () => {
    const ok = take();
    const out = [
      take({ shareConsent: false }),
      take({ copyPath: null }),
      take({ takeStatus: "removed" }),
      take({ takeStatus: "hidden_pending" }),
      take({ takeDeletedAt: days(1) }),
      take({ takePublic: false }),
      take({ formerUser: true }),
      take({ takeCreatedAt: days(91) }),
    ];
    expect(takePhotoEligible(take({ takeCreatedAt: days(89) }), NOW)).toBe(true);
    for (const r of out) expect(takePhotoEligible(r, NOW)).toBe(false);
    expect(placePhotoList({ venueName: "X", website: SITE, venue: [], takes: [...out, ok], now: NOW }).map((p) => p.id)).toEqual([ok.id]);
  });

  it("leaves out venue photos with no consent record, removed ones, paused sources, other origins and links we would hot-link", () => {
    const out = [
      venue({ consentKind: null, consentAt: null }),
      venue({ consentAt: null }),
      site({ pageUrl: null }),
      venue({ removedAt: days(0) }),
      venue({ sourceReadable: false }),
      venue({ origin: "partner" }),
      venue({ storagePath: null }),
    ];
    for (const r of out) expect(venuePhotoEligible(r)).toBe(false);
    expect(placePhotoList({ venueName: "X", website: SITE, venue: out, takes: [], now: NOW })).toEqual([]);
  });

  it("a place with no photo gives an empty list (the page keeps its art)", () => {
    expect(placePhotoList({ venueName: "X", website: SITE, venue: [], takes: [], now: NOW })).toEqual([]);
  });
});

describe("signing the list", () => {
  it("drops a photo whose link fails or throws; the rest stay in order", async () => {
    const list = placePhotoList({ venueName: "Test Grill", website: SITE, venue: [venue(), venue({ createdAt: days(3) })], takes: [take()], now: NOW });
    const out = await signPhotoList(list, async (bucket, path) => {
      if (path === list[0]!.path) return null;
      if (path === list[2]!.path) throw new Error("storage down");
      return `https://storage.test/${bucket}/${path}?token=r`;
    });
    expect(out.map((p) => p.id)).toEqual([list[1]!.id]);
    expect(out[0]).toEqual({ id: list[1]!.id, kind: "venue", url: `https://storage.test/place-photos/${list[1]!.path}?token=r`, credit: "Test Grill", pageUrl: null });
  });

  it("with no Storage at all the list is empty, never an error", async () => {
    const list = placePhotoList({ venueName: "X", website: SITE, venue: [venue()], takes: [take()], now: NOW });
    expect(await signPhotoList(list, async () => null)).toEqual([]);
  });
});

describe("venue photo paths", () => {
  it("must sit in the place's own folder with the right ending", () => {
    const file = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    expect(venuePhotoPathOk(PLACE, `${PLACE}/${file}.jpg`, "image/jpeg")).toBe(true);
    expect(venuePhotoPathOk(PLACE, `${PLACE}/${file}.png`, "image/jpeg")).toBe(false);
    expect(venuePhotoPathOk(PLACE, `${AUTHOR}/${file}.jpg`, "image/jpeg")).toBe(false);
    expect(venuePhotoPathOk(PLACE, `${PLACE}/../${file}.jpg`, "image/jpeg")).toBe(false);
    expect(venuePhotoPathOk(PLACE, `${PLACE}/${file}.gif`, "image/gif")).toBe(false);
  });
});
