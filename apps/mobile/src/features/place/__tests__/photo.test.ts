/** ps204: the place page's top photo and its credit; the fallback when there is none. */
import { PlaceResponse } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { heroPhoto } from "../photo";

const PHOTO = { id: "11111111-1111-4111-8111-111111111111", kind: "venue" as const, url: "https://storage.test/object/sign/venue-photos/a.jpg?token=r", credit: "Test Grill", pageUrl: null };

describe("the place page photo (ps204)", () => {
  it("shows the first photo with its credit", () => {
    const take = { ...PHOTO, id: "22222222-2222-4222-8222-222222222222", kind: "take" as const, credit: "From a Take" };
    expect(heroPhoto({ photos: [PHOTO, take] })).toEqual({ uri: PHOTO.url, creditLine: "Photo: Test Grill" });
    expect(heroPhoto({ photos: [take] })).toEqual({ uri: take.url, creditLine: "Photo: From a Take" });
    expect(heroPhoto({ photos: [{ ...PHOTO, kind: "venue_site", credit: "Test Grill website" }] })!.creditLine).toBe("Photo: Test Grill website");
  });

  it("no photo, an older API without the field, or a link that is not a web address: the fallback (null)", () => {
    expect(heroPhoto({ photos: [] })).toBeNull();
    expect(heroPhoto({})).toBeNull();
    expect(heroPhoto({ photos: null })).toBeNull();
    expect(heroPhoto({ photos: [{ ...PHOTO, url: "" }] })).toBeNull();
    expect(heroPhoto({ photos: [{ ...PHOTO, url: "javascript:alert(1)" }] })).toBeNull();
  });

  it("the contract accepts a place with photos and one without (older API)", () => {
    const place = {
      id: "33333333-3333-4333-8333-333333333333", name: "Test Grill", category: "food", subcategory: null, location: { lat: -1.28, lng: 36.82 },
      areaId: null, priceBand: null, pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: true, distanceM: null,
      address: null, cityId: null, phone: null, whatsapp: null, website: null, instagram: null, hours: null, bookingMethod: null,
      groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null, credits: [],
    };
    expect(PlaceResponse.safeParse({ place: { ...place, photos: [PHOTO] } }).success).toBe(true);
    expect(PlaceResponse.safeParse({ place }).success).toBe(true);
    expect(PlaceResponse.safeParse({ place: { ...place, photos: [{ ...PHOTO, kind: "stock" }] } }).success).toBe(false);
  });
});
