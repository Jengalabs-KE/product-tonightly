/**
 * Every route the venue page calls beyond the shared table in @tonightly/contracts, in the same
 * form (method, path, access), plus who owns it and whether the API serves it yet.
 *
 * - `live`: the API has it (B22 claims and opt-in, B30 Takes and replies, both on main; ps2010 the
 *   listing read, edit and "still right", `apps/api/src/modules/venue`).
 * - `pending`: proposed for B09 here; nothing serves it yet. With VENUE_MOCK=1 (local and test only)
 *   the mock in `_mock/` answers it; otherwise the page shows "opens soon" for that part.
 *
 * When B09 moves B22's and B30's contracts into packages/contracts, those entries can go and the
 * calls switch to the shared client; the pending ones become B09's routes with the same names.
 */
import type * as T from "./types";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type VenueRouteDef = {
  method: Method;
  path: string;
  /** Same meaning as packages/contracts: member = a full account (venue staff always are). */
  access: "public" | "user" | "member";
  owner: "B22" | "B30" | "B09" | "ps2010";
  backend: "live" | "pending";
};

/** Request and response types per route, for the typed caller. */
export interface VenueRouteTypes {
  // B22 (live)
  venueClaimsOpen: { res: { open: boolean } };
  startVenueClaim: { body: T.StartClaimBody; res: T.ClaimResponse };
  listMyVenueClaims: { res: T.ClaimList };
  newVenueClaimCode: { params: { claimId: string }; res: T.ClaimResponse };
  withdrawVenueClaim: { params: { claimId: string }; res: T.Ok };
  getVenueWhatsapp: { params: { placeId: string }; res: T.VenueWhatsappResponse };
  putVenueWhatsapp: { params: { placeId: string }; body: T.PutVenueWhatsappBody; res: T.VenueWhatsappResponse };
  deleteVenueWhatsapp: { params: { placeId: string }; res: T.VenueWhatsappResponse };
  // B30 (live)
  listPlaceTakes: { params: { placeId: string }; query?: { before?: string; limit?: number; view?: "all" }; res: T.TakeList };
  putVenueReply: { params: { takeId: string }; body: { body: string }; res: T.ReplyResponse };
  deleteVenueReply: { params: { takeId: string }; res: T.Ok };
  createReport: { body: T.CreateReportBody; res: T.ReportResponse };
  // ps2010 (live): the listing, stored as the `venue` source
  getVenueListing: { params: { placeId: string }; res: T.ListingResponse };
  updateVenueListing: { params: { placeId: string }; body: T.UpdateListingBody; res: T.ListingResponse };
  confirmVenueListing: { params: { placeId: string }; body: T.ConfirmListingBody; res: T.ListingResponse };
  // Proposed for B09 (pending)
  listMyVenues: { res: T.MyVenueList };
  startClaimUpload: { body: T.StartUploadBody; res: T.Upload };
  startVenueUpload: { params: { placeId: string }; body: T.StartUploadBody; res: T.Upload };
  addVenuePhotos: { params: { placeId: string }; body: T.AddPhotosBody; res: T.PhotoList };
  deleteVenuePhoto: { params: { placeId: string; photoId: string }; res: T.PhotoList };
  getVenueMenu: { params: { placeId: string }; res: T.MenuResponse };
  startMenuExtraction: { params: { placeId: string }; body: T.StartExtractionBody; res: T.DraftResponse };
  getMenuExtraction: { params: { placeId: string; draftId: string }; res: T.DraftResponse };
  discardMenuExtraction: { params: { placeId: string; draftId: string }; res: T.Ok };
  publishVenueMenu: { params: { placeId: string }; body: T.PublishMenuBody; res: T.MenuResponse };
  listVenueBookings: { params: { placeId: string }; query: { when: T.BookingWhen; before?: string }; res: T.BookingList };
  createVenueRequest: { params: { placeId: string }; body: T.CreateRequestBody; res: T.RequestResponse };
  listVenueRequests: { params: { placeId: string }; res: T.RequestList };
}
export type VenueRouteName = keyof VenueRouteTypes;

const live22 = { owner: "B22", backend: "live" } as const;
const live30 = { owner: "B30", backend: "live" } as const;
const live2010 = { owner: "ps2010", backend: "live" } as const;
const pending = { owner: "B09", backend: "pending" } as const;

export const venueRoutes: Record<VenueRouteName, VenueRouteDef> = {
  venueClaimsOpen: { method: "GET", path: "/venue-claims/open", access: "public", ...live22 },
  startVenueClaim: { method: "POST", path: "/venue-claims", access: "member", ...live22 },
  listMyVenueClaims: { method: "GET", path: "/me/venue-claims", access: "member", ...live22 },
  newVenueClaimCode: { method: "POST", path: "/venue-claims/:claimId/code", access: "member", ...live22 },
  withdrawVenueClaim: { method: "DELETE", path: "/venue-claims/:claimId", access: "member", ...live22 },
  getVenueWhatsapp: { method: "GET", path: "/venues/:placeId/whatsapp", access: "member", ...live22 },
  putVenueWhatsapp: { method: "PUT", path: "/venues/:placeId/whatsapp", access: "member", ...live22 },
  deleteVenueWhatsapp: { method: "DELETE", path: "/venues/:placeId/whatsapp", access: "member", ...live22 },

  listPlaceTakes: { method: "GET", path: "/places/:placeId/takes", access: "public", ...live30 },
  putVenueReply: { method: "PUT", path: "/takes/:takeId/reply", access: "member", ...live30 },
  deleteVenueReply: { method: "DELETE", path: "/takes/:takeId/reply", access: "member", ...live30 },
  createReport: { method: "POST", path: "/reports", access: "user", ...live30 },

  listMyVenues: { method: "GET", path: "/me/venues", access: "member", ...pending },
  startClaimUpload: { method: "POST", path: "/venue-claims/uploads", access: "member", ...pending },
  getVenueListing: { method: "GET", path: "/venues/:placeId/listing", access: "member", ...live2010 },
  updateVenueListing: { method: "PATCH", path: "/venues/:placeId/listing", access: "member", ...live2010 },
  confirmVenueListing: { method: "POST", path: "/venues/:placeId/listing/confirm", access: "member", ...live2010 },
  startVenueUpload: { method: "POST", path: "/venues/:placeId/uploads", access: "member", ...pending },
  addVenuePhotos: { method: "POST", path: "/venues/:placeId/photos", access: "member", ...pending },
  deleteVenuePhoto: { method: "DELETE", path: "/venues/:placeId/photos/:photoId", access: "member", ...pending },
  getVenueMenu: { method: "GET", path: "/venues/:placeId/menu", access: "member", ...pending },
  startMenuExtraction: { method: "POST", path: "/venues/:placeId/menu/extractions", access: "member", ...pending },
  getMenuExtraction: { method: "GET", path: "/venues/:placeId/menu/extractions/:draftId", access: "member", ...pending },
  discardMenuExtraction: { method: "DELETE", path: "/venues/:placeId/menu/extractions/:draftId", access: "member", ...pending },
  publishVenueMenu: { method: "PUT", path: "/venues/:placeId/menu", access: "member", ...pending },
  listVenueBookings: { method: "GET", path: "/venues/:placeId/bookings", access: "member", ...pending },
  createVenueRequest: { method: "POST", path: "/venues/:placeId/requests", access: "member", ...pending },
  listVenueRequests: { method: "GET", path: "/venues/:placeId/requests", access: "member", ...pending },
};

type Req<R> = (R extends { params: infer P } ? { params: P } : { params?: never }) &
  (R extends { query: infer Q } ? { query: Q } : R extends { query?: infer Q } ? { query?: Q } : { query?: never }) &
  (R extends { body: infer B } ? { body: B } : { body?: never });
export type VenueRequestOf<N extends VenueRouteName> = Req<VenueRouteTypes[N]>;
export type VenueResponseOf<N extends VenueRouteName> = VenueRouteTypes[N]["res"];

/** Matches a method and path to a route name (the mock uses it). */
export function matchRoute(method: string, path: string): { name: VenueRouteName; params: Record<string, string> } | null {
  for (const [name, def] of Object.entries(venueRoutes) as [VenueRouteName, VenueRouteDef][]) {
    if (def.method !== method) continue;
    const want = def.path.split("/");
    const got = path.split("/");
    if (want.length !== got.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < want.length; i++) {
      const w = want[i]!;
      const g = got[i]!;
      if (w.startsWith(":")) {
        if (!g) { ok = false; break; }
        params[w.slice(1)] = decodeURIComponent(g);
      } else if (w !== g) { ok = false; break; }
    }
    if (ok) return { name, params };
  }
  return null;
}
