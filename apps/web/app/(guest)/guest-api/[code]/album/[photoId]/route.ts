/** pt41: a guest's photo. POST: the upload finished (the API strips it and lists it). DELETE: remove it. */
import { albumResponse, guestAlbumApi } from "../../../../_lib/guest/album";
import { crossSite, json } from "../../../../_lib/guest/http";
import { fail } from "../../../../_lib/guest/outcome";
import { readToken } from "../../../../_lib/guest/session";

type Ctx = { params: Promise<{ code: string; photoId: string }> };

async function change(req: Request, { params }: Ctx, what: "done" | "remove"): Promise<Response> {
  const { code, photoId } = await params;
  if (crossSite(req)) return json({ error: { code: "bad_request", message: "Not from here." } }, 403);
  const t = await readToken(code);
  if (t.state !== "token") return albumResponse(fail("bad_token"), "album");
  return albumResponse(what === "done" ? await guestAlbumApi.done(code, t.token, photoId) : await guestAlbumApi.remove(code, t.token, photoId), "album");
}

export const POST = (req: Request, ctx: Ctx) => change(req, ctx, "done");
export const DELETE = (req: Request, ctx: Ctx) => change(req, ctx, "remove");
