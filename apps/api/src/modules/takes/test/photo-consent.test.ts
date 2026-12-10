/**
 * ps204: a Take photo shows on the place page only with the author's tick, from a copy under the
 * place's folder, credited "From a Take". Withdrawing the tick, deleting the Take or the account
 * takes it off. Needs the Takes test database (server gate).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryUploadSigner, setUploadSigner } from "../../system/uploads";
import { quick, takesEnv, type Person, type TakesEnv } from "./helpers";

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

async function uploadLink(who: Person): Promise<string> {
  const res = await env.app.request("http://api.test/me/uploads", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${who.token}`, "x-forwarded-for": who.ip },
    body: JSON.stringify({ purpose: "take_photo", contentType: "image/jpeg", bytes: 200_000 }),
  });
  return ((await res.json()) as { path: string }).path;
}

async function placePhotos(placeId: string): Promise<{ id: string; kind: string; url: string; credit: string }[]> {
  const res = await env.app.request(`http://api.test/places/${placeId}`);
  expect(res.status).toBe(200);
  return ((await res.json()) as { place: { photos?: { id: string; kind: string; url: string; credit: string }[] } }).place.photos ?? [];
}

describe("Take photo consent (ps204)", () => {
  it("off by default: the photo stays off the place page", async () => {
    const me = await env.person();
    const place = await env.place();
    const path = await uploadLink(me);
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path }] }));
    expect(take.photoConsent).toBe(false);
    expect(await placePhotos(place)).toEqual([]);
  });

  it("with the tick: copied under the place's folder, shown as From a Take, never with the author's ID", async () => {
    const me = await env.person();
    const reader = await env.person();
    const place = await env.place();
    const path = await uploadLink(me);
    const { take } = await me.api.call("createTake", quick(place, 4.5, { photos: [{ path }], photoConsent: true }));
    expect(take.photoConsent).toBe(true);
    const mediaId = take.photos[0]!.id;
    expect(signer.copies).toContainEqual({ bucket: "takes", from: path, to: `${place}/${mediaId}.jpg` });
    const photos = await placePhotos(place);
    expect(photos).toEqual([{ id: mediaId, kind: "take", url: expect.stringContaining(`${place}/${mediaId}.jpg`), credit: "From a Take", pageUrl: null }]);
    expect(JSON.stringify(photos)).not.toContain(me.userId);
    // Others never see whether the author ticked.
    expect((await reader.api.call("getTake", { params: { takeId: take.id } })).take.photoConsent).toBeUndefined();
  });

  it("an edit withdraws it: off the place page at once, the copy queued for deletion", async () => {
    const me = await env.person();
    const place = await env.place();
    const path = await uploadLink(me);
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path }], photoConsent: true }));
    const copy = `${place}/${take.photos[0]!.id}.jpg`;
    expect(await placePhotos(place)).toHaveLength(1);
    const edited = (await me.api.call("updateTake", { params: { takeId: take.id }, body: { photoConsent: false } })).take;
    expect(edited.photoConsent).toBe(false);
    expect(edited.editedAt).toBeNull(); // consent is not an edit of the words
    expect(await placePhotos(place)).toEqual([]);
    const [q] = await env.admin.sql`select 1 from public.storage_deletions where path = ${copy} and from_table = 'take_media'`;
    expect(q).toBeTruthy();
  });

  it("an edit can give it later; a photo added afterwards starts off, the earlier one stays on", async () => {
    const me = await env.person();
    const place = await env.place();
    const a = await uploadLink(me);
    const b = await uploadLink(me);
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path: a }] }));
    await me.api.call("updateTake", { params: { takeId: take.id }, body: { photoConsent: true } });
    expect(await placePhotos(place)).toHaveLength(1);
    await me.api.call("updateTake", { params: { takeId: take.id }, body: { photos: [{ path: a }, { path: b }] } });
    expect(await placePhotos(place)).toHaveLength(1);
  });

  it("swapping a consented photo for a new one without the tick leaves no photo on the place page", async () => {
    const me = await env.person();
    const place = await env.place();
    const a = await uploadLink(me);
    const b = await uploadLink(me);
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path: a }], photoConsent: true }));
    expect(await placePhotos(place)).toHaveLength(1);
    await me.api.call("updateTake", { params: { takeId: take.id }, body: { photos: [{ path: b }] } });
    expect(await placePhotos(place)).toEqual([]);
  });

  it("an edit that adds a photo and sends photoConsent: true shows both", async () => {
    const me = await env.person();
    const place = await env.place();
    const a = await uploadLink(me);
    const b = await uploadLink(me);
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path: a }], photoConsent: true }));
    await me.api.call("updateTake", { params: { takeId: take.id }, body: { photos: [{ path: a }, { path: b }], photoConsent: true } });
    expect(await placePhotos(place)).toHaveLength(2);
  });

  it("deleting the Take takes the photo off", async () => {
    const me = await env.person();
    const place = await env.place();
    const path = await uploadLink(me);
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path }], photoConsent: true }));
    expect(await placePhotos(place)).toHaveLength(1);
    await me.api.call("deleteTake", { params: { takeId: take.id } });
    expect(await placePhotos(place)).toEqual([]);
    const [m] = await env.admin.sql<{ shareConsent: boolean }[]>`select share_consent from public.take_media where take_id = ${take.id}`;
    expect(m === undefined || m.shareConsent === false).toBe(true);
  });

  it("an account deleted with its Takes kept as former user: the photo goes off", async () => {
    const me = await env.person();
    const place = await env.place();
    const path = await uploadLink(me);
    const { take } = await me.api.call("createTake", quick(place, 4, { photos: [{ path }], photoConsent: true }));
    await env.admin.sql`select private.delete_account(${me.userId}::uuid, true)`;
    expect(await placePhotos(place)).toEqual([]);
    const [m] = await env.admin.sql<{ shareConsent: boolean; placeCopyPath: string | null }[]>`
      select share_consent, place_copy_path from public.take_media where take_id = ${take.id}`;
    expect(m).toEqual({ shareConsent: false, placeCopyPath: null });
  });
});
