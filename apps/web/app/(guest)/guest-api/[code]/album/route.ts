/**
 * pt41: the guest's album on a happened plan. GET lists it; POST asks for a one-time upload link
 * (with the consent tick). The token comes from the cookie and never reaches the page.
 */
import { ALBUM_TYPES, albumResponse, guestAlbumApi, type AlbumType } from "../../../_lib/guest/album";
import { crossSite, json, readBody } from "../../../_lib/guest/http";
import { fail } from "../../../_lib/guest/outcome";
import { readToken } from "../../../_lib/guest/session";

type Ctx = { params: Promise<{ code: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  const t = await readToken(code);
  if (t.state !== "token") return albumResponse(fail("bad_token"), "album");
  return albumResponse(await guestAlbumApi.list(code, t.token), "album");
}

export async function POST(req: Request, { params }: Ctx) {
  const { code } = await params;
  if (crossSite(req)) return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const t = await readToken(code);
  if (t.state !== "token") return albumResponse(fail("bad_token"), "upload");
  const body = await readBody(req);
  if (!body) return albumResponse(fail("bad_request"), "upload");
  if (body.consent !== true) return albumResponse(fail("bad_request", "Tick the box to say the people in this photo are happy for it to be shared."), "upload");
  if (!ALBUM_TYPES.includes(body.contentType as AlbumType)) return albumResponse(fail("bad_request", "Pick a jpg, png or webp photo."), "upload");
  if (typeof body.bytes !== "number" || !Number.isInteger(body.bytes) || body.bytes <= 0) return albumResponse(fail("bad_request"), "upload");
  return albumResponse(await guestAlbumApi.start(code, t.token, { contentType: body.contentType as AlbumType, bytes: body.bytes, consent: true }), "upload");
}
