// ps204: one free photo of a place, served from this site (see ../../../../_lib/photo.ts).
import { orNotFound, serverApi } from "@/src/consumer/lib/server-api";
import { loadPlacePhoto } from "../../../_lib/photo";

export async function GET(_req: Request, { params }: { params: Promise<{ placeId: string; photoId: string }> }) {
  const { placeId, photoId } = await params;
  const r = await loadPlacePhoto(placeId, photoId, async (id) => {
    const res = await orNotFound(serverApi(300).call("getPlace", { params: { placeId: id } }));
    return res?.place.photos ?? null;
  });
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
