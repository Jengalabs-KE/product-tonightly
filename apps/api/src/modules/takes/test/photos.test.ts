/** A Take with photos, end to end: a signed upload link, the Take, and the photo shown with a signed read link. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryUploadSigner, setUploadSigner } from "../../system/uploads";
import { expectError, quick, takesEnv, type Person, type TakesEnv } from "./helpers";

let env: TakesEnv;
let signer: MemoryUploadSigner;
beforeAll(async () => {
  env = await takesEnv();
  signer = new MemoryUploadSigner();
  setUploadSigner(signer);
});
afterAll(async () => {
  setUploadSigner(null);
  await env.close();
});

/** `POST /me/uploads` as the phone sends it (system module). */
async function uploadLink(who: Person, contentType = "image/jpeg", bytes = 200_000) {
  const res = await env.app.request("http://api.test/me/uploads", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${who.token}`, "x-forwarded-for": who.ip },
    body: JSON.stringify({ purpose: "take_photo", contentType, bytes }),
  });
  return { status: res.status, body: (await res.json()) as { bucket: string; path: string; uploadUrl: string; method: string } };
}

describe("a Take with photos", () => {
  it("saves photos uploaded by signed link and shows each with a signed read link, on the Take and on the place", async () => {
    const me = await env.person();
    const reader = await env.person();
    const place = await env.place();
    const one = await uploadLink(me);
    const two = await uploadLink(me, "image/png");
    expect(one.status).toBe(201);
    expect(one.body).toMatchObject({ bucket: "takes", method: "PUT" });
    expect(one.body.path.startsWith(`${me.userId}/`)).toBe(true);
    expect(two.body.path).toMatch(/\.png$/);

    const { take } = await me.api.call("createTake", quick(place, 4.5, {
      text: "Grilled tilapia, worth the wait.",
      photos: [{ path: one.body.path, dishTag: "Tilapia" }, { path: two.body.path }],
    }));
    expect(take.photos.map((p) => p.path)).toEqual([one.body.path, two.body.path]);
    expect(take.photos[0]!.dishTag).toBe("Tilapia");

    const seen = (await reader.api.call("getTake", { params: { takeId: take.id } })).take;
    expect(seen.photos).toHaveLength(2);
    expect(seen.photos.map((p) => p.path)).toEqual([undefined, undefined]); // pxeight: only the writer is told
    for (const [i, p] of seen.photos.entries()) expect(p.url).toContain(`/object/sign/takes/${take.photos[i]!.path}`);
    const onPlace = (await reader.api.call("listPlaceTakes", { params: { placeId: place } })).takes;
    expect(onPlace[0]!.photos.map((p) => p.url)).toEqual(seen.photos.map((p) => p.url));
    // Signed out readers see the photos too: Takes are public.
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.photos[0]!.url).toBeTruthy();
  });

  it("keeps, drops and adds photos on edit", async () => {
    const me = await env.person();
    const place = await env.place();
    const a = (await uploadLink(me)).body.path;
    const b = (await uploadLink(me)).body.path;
    const c = (await uploadLink(me)).body.path;
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path: a }, { path: b }] }));
    const edited = (await me.api.call("updateTake", { params: { takeId: take.id }, body: { photos: [{ path: b, dishTag: "Chapati" }, { path: c }] } })).take;
    expect(edited.photos.map((p) => [p.path, p.dishTag])).toEqual([[b, "Chapati"], [c, null]]);
    // A new order is kept too.
    const turned = (await me.api.call("updateTake", { params: { takeId: take.id }, body: { photos: [{ path: c }, { path: b }] } })).take;
    expect(turned.photos.map((p) => p.path)).toEqual([c, b]);
    expect(edited.editedAt).not.toBeNull();
  });

  it("refuses photos in someone else's folder, more than six, and a dish name with a phone number", async () => {
    const me = await env.person();
    const other = await env.person();
    const place = await env.place();
    const theirs = (await uploadLink(other)).body.path;
    await expectError(me.api.call("createTake", quick(place, 4, { photos: [{ path: theirs }] })), 400);
    const seven = await Promise.all(Array.from({ length: 7 }, async () => ({ path: (await uploadLink(me)).body.path })));
    await expectError(me.api.call("createTake", quick(place, 4, { photos: seven })), 400);
    const mine = (await uploadLink(me)).body.path;
    await expectError(me.api.call("createTake", quick(place, 4, { photos: [{ path: mine, dishTag: "Call 0712 345 678" }] })), 400);
  });

  it("refuses a photo whose file was cleared before the Take was posted, and names it by its field, not by a number (pf37a, pxbill)", async () => {
    const me = await env.person();
    const place = await env.place();
    const [kept, cleared, fresh] = await Promise.all([1, 2, 3].map(async () => (await uploadLink(me)).body.path)) as [string, string, string];
    const queue = (path: string, outcome: string | null) => env.admin.sql`
      insert into public.storage_deletions (path, from_table, reason, done_at, outcome)
      values (${path}, 'take_media', 'never posted', ${outcome ? new Date() : null}, ${outcome})`;
    await queue(cleared, "deleted");
    await queue(fresh, null); // still in the queue: a photo posted now is kept
    // The form may show photos that were not sent, so a number in the words could point at the wrong one.
    const say = "A photo waited too long and was cleared. Remove it and add it again.";
    const refused = { status: 400, message: say, issues: [{ path: "body.photos.1.path", message: "Add this photo again." }] };
    await expect(me.api.call("createTake", quick(place, 4, { photos: [{ path: kept }, { path: cleared }] }))).rejects.toMatchObject(refused);
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path: kept }, { path: fresh }] }));
    await expect(me.api.call("updateTake", { params: { takeId: take.id }, body: { photos: [{ path: kept }, { path: cleared }] } })).rejects.toMatchObject(refused);
    // A photo already on the Take never blocks an edit.
    await queue(kept, "deleted");
    expect((await me.api.call("updateTake", { params: { takeId: take.id }, body: { photos: [{ path: kept }] } })).take.photos).toHaveLength(1);
  });

  it("refuses an upload link for a file that is too big or not an image", async () => {
    const me = await env.person();
    expect((await uploadLink(me, "image/jpeg", 6 * 1024 * 1024)).status).toBe(400);
    expect((await uploadLink(me, "image/gif")).status).toBe(400);
  });
});
