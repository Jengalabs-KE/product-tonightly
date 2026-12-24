// pwalk13 M2: the claim code's expiry shows the day, not only the hour (the code works for 7 days).
import { afterEach, describe, expect, it, vi } from "vitest";
import { button, click, mount, until } from "./dom";

// 3:06 in the morning in Nairobi, a week on.
const EXPIRES = "2026-12-31T00:06:00Z";
const claim = { id: "c1", placeId: "p1", method: "code", status: "pending", createdAt: "2026-12-24T00:06:00Z" };
const venue = async (name: string) => {
  if (name === "listMyVenueClaims") return { claims: [claim] };
  if (name === "newVenueClaimCode") return { claim, whatsappCode: { code: "ABC123", link: "https://wa.me/254000000001", numberEndsWith: "001", expiresAt: EXPIRES } };
  throw new Error(`Unexpected ${name}`);
};
const session = { state: { status: "signed-in", me: { id: "u1", firstName: "Asha" } }, venue, api: { call: async () => ({}) }, mockOn: false, signOut: async () => {}, claimsOpen: true };
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));

const { ClaimFlow } = await import("../_components/claim/ClaimFlow");
const text = () => document.body.textContent ?? "";

let page: Awaited<ReturnType<typeof mount>>;
afterEach(async () => { await page.unmount(); });

describe("the claim code's expiry", () => {
  it("names the day and the date with the time", async () => {
    page = await mount(<ClaimFlow place={{ id: "p1", name: "Saffron Yard", category: "food", subcategory: null, address: null, isClaimed: false, whatsapp: "+254000000001", lastVerified: null, source: null }} />);
    await until(() => text().includes("Get a code"), "the waiting step");
    await click(button("Get a code"));
    expect(text()).toContain("The code works until Thursday 31 December, 3:06.");
  });
});
