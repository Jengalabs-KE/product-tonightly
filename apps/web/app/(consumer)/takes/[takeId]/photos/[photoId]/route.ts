// One photo of a Take, for whoever may see the Take (a visitor, or the person whose sign-in is sent), served from this site so the page's content policy can stay "our own
// images only". The API signs a short-lived link to the private bucket; this route fetches it on the
// server and passes the image on. Nothing is stored here.
import { API_URL_SERVER } from "@/src/consumer/lib/config";
import { viewerHeaders } from "@/src/consumer/lib/server-api";
import { loadPhoto } from "../../../_lib/takes";

export async function GET(req: Request, { params }: { params: Promise<{ takeId: string; photoId: string }> }) {
  const { takeId, photoId } = await params;
  const authorization = req.headers.get("authorization");
  const headers = { ...(await viewerHeaders()), ...(authorization ? { authorization } : {}) };
  const r = await loadPhoto(takeId, photoId, API_URL_SERVER, fetch, headers);
  if (r.kind === "not_found") return new Response("Not found", { status: 404 });
  if (r.kind === "error") return new Response("Photo unavailable", { status: 502 });
  return new Response(r.body, {
    status: 200,
    headers: {
      "content-type": r.contentType,
      // Never stored: who may see it can change at any time, and a deleted Take or photo goes at once.
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
