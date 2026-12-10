/** pt41: a joined guest reports a photo in the album. The API files it in the takedown queue. */
import { albumResponse, guestAlbumApi } from "../../../../../_lib/guest/album";
import { crossSite, json } from "../../../../../_lib/guest/http";
import { fail } from "../../../../../_lib/guest/outcome";
import { readToken } from "../../../../../_lib/guest/session";

type Ctx = { params: Promise<{ code: string; photoId: string }> };

export async function POST(req: Request, { params }: Ctx): Promise<Response> {
  const { code, photoId } = await params;
  if (crossSite(req)) return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const t = await readToken(code);
  if (t.state !== "token") return albumResponse(fail("bad_token"), "report");
  const body = (await req.json().catch(() => null)) as { note?: unknown } | null;
  const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : undefined;
  return albumResponse(await guestAlbumApi.report(code, t.token, photoId, note), "report");
}
