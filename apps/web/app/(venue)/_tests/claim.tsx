// The claim flow with a signed-in person and a made-up venue; the API is stood in for.
import { vi } from "vitest";
import type { ClaimPlace } from "../_components/claim/ClaimFlow";

export const calls: Array<{ name: string; req: unknown }> = [];
export const world: { claims: unknown[] } = { claims: [] };

const venue = async (name: string, req?: { body?: Record<string, unknown> }) => {
  calls.push({ name, req });
  if (name === "listMyVenueClaims") return { claims: world.claims };
  if (name === "startVenueClaim") {
    const claim = { id: "c1", placeId: "p1", method: req!.body!.method, status: "pending", createdAt: "2026-12-01T00:00:00Z" };
    world.claims = [claim];
    return { claim, whatsappCode: null };
  }
  throw new Error(`Unexpected ${name}`);
};
export const session = { state: { status: "signed-in", me: { id: "u1", firstName: "Asha" } }, venue, api: { call: async () => ({}) }, mockOn: false, claimsOpen: true, signOut: async () => {} };
vi.mock("../_lib/session", () => ({ useVenueSession: () => session }));

export const PLACE: ClaimPlace = {
  id: "p1", name: "Saffron Yard", category: "food", subcategory: null, address: null, isClaimed: false,
  whatsapp: "+254000000001", lastVerified: null, source: null,
};
