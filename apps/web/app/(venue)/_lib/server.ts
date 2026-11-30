/** Server-side reads for the venue pages' first paint (public routes only, no session). */
import { ApiCallError, createClient } from "@tonightly/contracts";
import type { ClaimPlace } from "../_components/claim/ClaimFlow";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const serverApi = () => createClient({ baseUrl: process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_TONIGHTLY_API_URL || "http://127.0.0.1:5185" });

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
