/** Server-side reads for the venue pages' first paint (public routes only, no session). */
import { fullAddress } from "../../../src/public-address";
import { ApiCallError, createClient } from "@tonightly/contracts";
import { createVenueCaller } from "./client";
import type { ClaimPlace } from "../_components/claim/ClaimFlow";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const base = () => process.env.API_URL || fullAddress(process.env.NEXT_PUBLIC_API_URL) || fullAddress(process.env.NEXT_PUBLIC_TONIGHTLY_API_URL) || "http://127.0.0.1:5185";
const serverApi = () => createClient({ baseUrl: base() });

/**
 * Whether the API takes venue claims and runs WhatsApp (its WA_WITH_API setting). Without it the venue pages show
 * nothing about either. No answer counts as no: a claim that can't be sent is never offered.
 */
export async function claimsOpen(): Promise<boolean> {
  const ask = createVenueCaller({
    baseUrl: base(), mockBase: "", mockOn: false,
    fetch: (url, init) => fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(4000) }),
  });
  return ask("venueClaimsOpen").then((r) => r.open === true, () => false);
}

/** The public listing a claim starts from, or null when there is no such live place. */
export async function claimPlace(placeId: string): Promise<ClaimPlace | null> {
  if (!UUID.test(placeId)) return null;
  try {
    const { place } = await serverApi().call("getPlace", { params: { placeId } });
    return {
      id: place.id,
      name: place.name,
      category: place.category,
      subcategory: place.subcategory,
      address: place.address,
      isClaimed: place.isClaimed,
      whatsapp: place.whatsapp,
      lastVerified: place.lastVerified,
      source: place.credits[0]?.attribution ?? place.credits[0]?.source ?? null,
    };
  } catch (e) {
    if (e instanceof ApiCallError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}
