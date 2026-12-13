/**
 * ps204: free place photos through the API. Needs the test database (server gate).
 * - Only an owner or manager of a place with a verified claim adds and removes its photos.
 * - The place detail lists venue photos, then Take photos with consent, each credited, no person named.
 * - A failed signed link drops the photo, never the page.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryUploadSigner, setUploadSigner, type UploadSigner } from "../../src/modules/system/uploads";
import { caller, expectApiError, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let signer: MemoryUploadSigner;
beforeAll(async () => {
  env = await testEnv();
  signer = new MemoryUploadSigner();
  setUploadSigner(signer);
});
afterAll(async () => {
  setUploadSigner(null);
  await env.close();
});

/** A place with a verified claim and `role` on its staff. */
async function claimedPlace(role: "owner" | "manager" | "host" = "owner", verified = true) {
  const [placeId] = await seedPlaces(env, 1);
  const staff = await signIn(env);
  await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${placeId!}, ${staff.userId}, ${role})`;
  await env.admin.sql`insert into public.venue_claims (place_id, user_id, method, status, verified_at, terms_version)
                       values (${placeId!}, ${staff.userId}, 'code', ${verified ? "verified" : "pending"}, ${verified ? new Date() : null}, 'test')`;
  return { placeId: placeId!, staff };
}

async function addOne(who: Awaited<ReturnType<typeof signIn>>, placeId: string, contentType: "image/jpeg" | "image/png" = "image/jpeg") {
  const up = await who.client.call("startPlacePhotoUpload", { params: { placeId }, body: { contentType, bytes: 300_000 } });
  return who.client.call("addPlacePhoto", { params: { placeId }, body: { path: up.path, contentType, consent: true } });
}

describe("venue photos (ps204)", () => {
  it("an owner of a verified claim uploads, adds (credited to the venue) and removes a photo", async () => {
    const { placeId, staff } = await claimedPlace("owner");
    const up = await staff.client.call("startPlacePhotoUpload", { params: { placeId }, body: { contentType: "image/png", bytes: 500_000 } });
    expect(up).toMatchObject({ bucket: "place-photos", method: "PUT", maxBytes: 6 * 1024 * 1024 });
    expect(up.path).toMatch(new RegExp(`^${placeId}/[0-9a-f-]{36}\\.png$`));
    const { photo } = await staff.client.call("addPlacePhoto", { params: { placeId }, body: { path: up.path, contentType: "image/png", consent: true } });
    const [name] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${placeId}`;
    expect(photo).toMatchObject({ placeId, credit: name!.name });
    const [row] = await env.admin.sql<{ consentKind: string; consentBy: string; origin: string }[]>`
      select consent_kind, consent_by, origin from public.place_photos where id = ${photo.id}`;
    expect(row).toEqual({ consentKind: "venue_upload", consentBy: staff.userId, origin: "venue" });

    const { place } = await caller(env).client.call("getPlace", { params: { placeId } });
    expect(place.photos).toEqual([{ id: photo.id, kind: "venue", url: expect.stringContaining(up.path), credit: name!.name, pageUrl: null }]);

    await staff.client.call("removePlacePhoto", { params: { placeId, photoId: photo.id } });
    const after = await caller(env).client.call("getPlace", { params: { placeId } });
    expect(after.place.photos).toEqual([]);
    const [gone] = await env.admin.sql<{ removedAt: Date | null; storagePath: string | null }[]>`
      select removed_at, storage_path from public.place_photos where id = ${photo.id}`;
    expect(gone!.removedAt).not.toBeNull();
    expect(gone!.storagePath).toBeNull();
    const [queued] = await env.admin.sql`select 1 from public.storage_deletions where path = ${up.path}`;
    expect(queued).toBeTruthy();
    await expectApiError(staff.client.call("removePlacePhoto", { params: { placeId, photoId: photo.id } }), 404);
  });

  it("a manager may too; a host, a pending claim, another place's staff and a stranger are refused", async () => {
    const mgr = await claimedPlace("manager");
    await addOne(mgr.staff, mgr.placeId);

    const host = await claimedPlace("host");
    await expectApiError(host.staff.client.call("startPlacePhotoUpload", { params: { placeId: host.placeId }, body: { contentType: "image/jpeg", bytes: 1000 } }), 403);

    const pending = await claimedPlace("owner", false);
    await expectApiError(pending.staff.client.call("startPlacePhotoUpload", { params: { placeId: pending.placeId }, body: { contentType: "image/jpeg", bytes: 1000 } }), 403);

    // Staff of another place: refused on this one, and their own path is refused here too.
    const other = await claimedPlace("owner");
    await expectApiError(other.staff.client.call("startPlacePhotoUpload", { params: { placeId: mgr.placeId }, body: { contentType: "image/jpeg", bytes: 1000 } }), 403);
    const theirs = await other.staff.client.call("startPlacePhotoUpload", { params: { placeId: other.placeId }, body: { contentType: "image/jpeg", bytes: 1000 } });
    await expectApiError(mgr.staff.client.call("addPlacePhoto", { params: { placeId: mgr.placeId }, body: { path: theirs.path, contentType: "image/jpeg", consent: true } }), 400);

    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("addPlacePhoto", { params: { placeId: mgr.placeId }, body: { path: `${mgr.placeId}/${randomUUID()}.jpg`, contentType: "image/jpeg", consent: true } }), 403);
    const [p] = await env.admin.sql<{ id: string }[]>`select id from public.place_photos where place_id = ${mgr.placeId} limit 1`;
    await expectApiError(stranger.client.call("removePlacePhoto", { params: { placeId: mgr.placeId, photoId: p!.id } }), 403);
    // Signed out: no account, no photos.
    await expectApiError(caller(env).client.call("startPlacePhotoUpload", { params: { placeId: mgr.placeId }, body: { contentType: "image/jpeg", bytes: 1000 } }), 401);
  });

  it("refuses a wrong type, a file over 6 MB, a path never given, a wrong ending, and no consent tick", async () => {
    const { placeId, staff } = await claimedPlace("owner");
    await expectApiError(staff.client.call("startPlacePhotoUpload", { params: { placeId }, body: { contentType: "image/gif" as never, bytes: 1000 } }), 400);
    await expectApiError(staff.client.call("startPlacePhotoUpload", { params: { placeId }, body: { contentType: "image/jpeg", bytes: 6 * 1024 * 1024 + 1 } }), 400);
    await expectApiError(staff.client.call("addPlacePhoto", { params: { placeId }, body: { path: `${placeId}/${randomUUID()}.jpg`, contentType: "image/jpeg", consent: true } }), 400);
    const up = await staff.client.call("startPlacePhotoUpload", { params: { placeId }, body: { contentType: "image/jpeg", bytes: 1000 } });
    await expectApiError(staff.client.call("addPlacePhoto", { params: { placeId }, body: { path: up.path, contentType: "image/png", consent: true } }), 400);
    await expectApiError(staff.client.call("addPlacePhoto", { params: { placeId }, body: { path: up.path, contentType: "image/jpeg", consent: false as never } }), 400);
    await expectApiError(staff.client.call("addPlacePhoto", { params: { placeId }, body: { path: up.path, contentType: "image/jpeg" } as never }), 400);
    // A place that does not exist.
    await expectApiError(staff.client.call("startPlacePhotoUpload", { params: { placeId: randomUUID() }, body: { contentType: "image/jpeg", bytes: 1000 } }), 404);
  });
});

describe("the place photo list (ps204)", () => {
  async function takeWithPhoto(placeId: string, over: { consent?: boolean; status?: string; ageDays?: number } = {}) {
    const author = await signIn(env);
    const [t] = await env.admin.sql<{ id: string }[]>`
      insert into public.takes (author_id, place_id, overall, status, created_at)
      values (${author.userId}, ${placeId}, 4, ${over.status ?? "live"}, now() - make_interval(days => ${over.ageDays ?? 1}))
      returning id`;
    const path = `${author.userId}/${randomUUID()}.jpg`;
    const consent = over.consent ?? true;
    const [m] = await env.admin.sql<{ id: string }[]>`
      insert into public.take_media (take_id, storage_path, share_consent, share_consent_at)
      values (${t!.id}, ${path}, ${consent}, ${consent ? new Date() : null}) returning id`;
    // The place-page copy the API makes after the tick (copyConsentedTakePhotos).
    const copy = `${placeId}/${m!.id}.jpg`;
    if (consent) await env.admin.sql`update public.take_media set place_copy_path = ${copy} where id = ${m!.id}`;
    return { author, takeId: t!.id, mediaId: m!.id, path, copy };
  }

  it("venue first, then Take photos with consent; no unconsented, hidden or old ones; no person named", async () => {
    const { placeId, staff } = await claimedPlace("owner");
    const { photo } = await addOne(staff, placeId);
    const ok = await takeWithPhoto(placeId);
    await takeWithPhoto(placeId, { consent: false });
    await takeWithPhoto(placeId, { status: "hidden_pending" });
    await takeWithPhoto(placeId, { status: "removed" });
    await takeWithPhoto(placeId, { ageDays: 120 });
    const { place } = await caller(env).client.call("getPlace", { params: { placeId } });
    expect(place.photos!.map((p) => [p.id, p.kind, p.credit])).toEqual([
      [photo.id, "venue", expect.any(String)],
      [ok.mediaId, "take", "From a Take"],
    ]);
    // The link is to the place-page copy, never the author's folder (their account ID).
    const text = JSON.stringify(place.photos);
    expect(text).not.toContain(ok.author.userId);
    expect(text).toContain(ok.copy);
  });

  it("consent withdrawn clears the copy and queues its file", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const t = await takeWithPhoto(placeId!);
    await env.admin.sql`update public.take_media set share_consent = false where id = ${t.mediaId}`;
    const [row] = await env.admin.sql<{ placeCopyPath: string | null; shareConsentAt: Date | null }[]>`
      select place_copy_path, share_consent_at from public.take_media where id = ${t.mediaId}`;
    expect(row).toEqual({ placeCopyPath: null, shareConsentAt: null });
    const [queued] = await env.admin.sql`select 1 from public.storage_deletions where path = ${t.copy} and from_table = 'take_media'`;
    expect(queued).toBeTruthy();
  });

  it("a friends-only author's photo is not on the place page", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const t = await takeWithPhoto(placeId!);
    await env.admin.sql`insert into public.user_profiles (user_id, privacy) values (${t.author.userId}, '{"visits":"friends","takes":"friends","plans":"friends","hide_from_search":false}'::jsonb)
                         on conflict (user_id) do update set privacy = public.user_profiles.privacy || '{"takes": "friends"}'::jsonb`;
    const { place } = await caller(env).client.call("getPlace", { params: { placeId: placeId! } });
    expect(place.photos).toEqual([]);
  });

  it("withdrawing consent, deleting the Take or removing it takes the photo off", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const a = await takeWithPhoto(placeId!);
    const b = await takeWithPhoto(placeId!);
    const list = async () => (await caller(env).client.call("getPlace", { params: { placeId: placeId! } })).place.photos!.map((p) => p.id);
    expect((await list()).sort()).toEqual([a.mediaId, b.mediaId].sort());
    await env.admin.sql`update public.take_media set share_consent = false, share_consent_at = null where id = ${a.mediaId}`;
    expect(await list()).toEqual([b.mediaId]);
    await env.admin.sql`update public.takes set deleted_at = now() where id = ${b.takeId}`;
    expect(await list()).toEqual([]);
  });

  it("a failed signed link drops the photo and the page still loads", async () => {
    const { placeId, staff } = await claimedPlace("owner");
    await addOne(staff, placeId);
    const failing: UploadSigner = {
      signUpload: (bucket, path) => signer.signUpload(bucket, path),
      signRead: async () => { throw new Error("storage down"); },
    };
    setUploadSigner(failing);
    try {
      const { place } = await caller(env).client.call("getPlace", { params: { placeId } });
      expect(place.id).toBe(placeId);
      expect(place.photos).toEqual([]);
    } finally {
      setUploadSigner(signer);
    }
  });
});
