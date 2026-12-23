// ps204: one free photo of a place, served from this site (see ../../../../_lib/photo.ts).
import { orNotFound, serverApi } from "@/src/consumer/lib/server-api";
import { loadPlacePhoto, MAX_CARD_PHOTO_BYTES, MAX_PLACE_PHOTO_BYTES } from "../../../_lib/photo";

export async function GET(req: Request, { params }: { params: Promise<{ placeId: string; photoId: string }> }) {
  const { placeId, photoId } = await params;
  const r = await loadPlacePhoto(placeId, photoId, async (id) => {
    const res = await orNotFound(serverApi(300, { forViewer: false }).call("getPlace", { params: { placeId: id } }));
    return res?.place.photos ?? null;
  }, fetch, new URL(req.url).searchParams.get("size") === "card" ? MAX_CARD_PHOTO_BYTES : MAX_PLACE_PHOTO_BYTES);
  // Over the card size: nothing to show, so the page draws the art stand-in.
  if (r.kind === "too_big") return new Response("Photo too heavy for a card", { status: 404, headers: { "cache-control": "public, max-age=300" } });
  if (r.kind === "not_found") return new Response("Not found", { status: 404 });
  if (r.kind === "error") return new Response("Photo unavailable", { status: 502 });
  return new Response(r.body, {
    status: 200,
    headers: {
      "content-type": r.contentType,
      // A removed photo, or one whose consent was withdrawn, stops showing within minutes.
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff",
    },
  });
}
