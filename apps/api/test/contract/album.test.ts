/**
 * pt41: the shared album on a happened Plan. Needs the database (pt41_01 applied): run with
 * `pnpm --filter @tonightly/api test:db`. Storage is MemoryUploadSigner + MemoryStorage: the test puts
 * the bytes a phone would upload. The photos are made-up fixture files, never real people.
 */
import { ALBUM_LIMITS } from "@tonightly/contracts";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ALBUM_BUCKET, MemoryUploadSigner, setUploadSigner } from "../../src/modules/system/uploads";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { hasLocation, jpegWithGps, pngWithGps } from "../../../../packages/contracts/test/image-fixtures";

let env: TestEnv;
let signer: MemoryUploadSigner;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(() => {
  signer = new MemoryUploadSigner();
  setUploadSigner(signer);
});
afterEach(() => setUploadSigner(null));

/** A group-loop plan with an organiser, a member who joined by the link, and a light guest; then it happens. */
async function night(o: { happen?: boolean } = {}) {
  const a = await signIn(env);
  const b = await signIn(env);
  const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple" } });
  const [placeId] = await seedPlaces(env, 1);
  await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
  await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const code = plan.linkCode!;
  const joined = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName: "Testguest" } });
  const g = caller(env, { headers: { "x-guest-token": joined.token } });
  if (o.happen !== false) await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
  return { a, b, g, plan, planId: plan.id, code, guestToken: joined.token, m: { planId: plan.id }, gp: { linkCode: code } };
}

const jpeg = { contentType: "image/jpeg" as const, bytes: 2000, consent: true as const };

/** Puts the file where the signed link would have, as the phone's PUT does. */
function arrive(bytes: Uint8Array, contentType = "image/jpeg") {
  const path = signer.signed.at(-1)!.path;
  env.storage.objects.set(`${ALBUM_BUCKET}/${path}`, { bytes, contentType });
  return path;
}

describe("adding and seeing photos", () => {
  it("a member and a joined guest of a happened plan each add a photo and see the other's", async () => {
    const n = await night();
    const up = await n.b.client.call("startAlbumPhoto", { params: n.m, body: jpeg });
    expect(up).toMatchObject({ method: "PUT", maxBytes: ALBUM_LIMITS.maxBytes });
    const mPath = arrive(jpegWithGps());
    expect(mPath.startsWith(`${n.planId}/`)).toBe(true);
    // Not listed until done.
    expect((await n.a.client.call("getAlbum", { params: n.m })).photos).toHaveLength(0);
    const afterMember = await n.b.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: up.photoId } });
    expect(afterMember.photos).toHaveLength(1);
    expect(afterMember.photos[0]).toMatchObject({ mine: true, canRemove: true, addedBy: { kind: "member" } });

    const gu = await n.g.client.call("startGuestAlbumPhoto", { params: n.gp, body: { ...jpeg, contentType: "image/png" } });
    arrive(pngWithGps(), "image/png");
    const seenByGuest = await n.g.client.call("finishGuestAlbumPhoto", { params: { ...n.gp, photoId: gu.photoId } });
    expect(seenByGuest.switchedOn).toBe(true);
    expect(seenByGuest.photos.map((p) => [p.addedBy.kind, p.mine, p.canRemove])).toEqual([["member", false, false], ["guest", true, true]]);
    expect(seenByGuest.photos[1]!.addedBy.firstName).toBe("Testguest");
    expect(seenByGuest.photos.every((p) => p.url?.includes(`/object/sign/${ALBUM_BUCKET}/`))).toBe(true);

    const seenByOrganiser = await n.a.client.call("getAlbum", { params: n.m });
    expect(seenByOrganiser.photos.map((p) => p.canRemove)).toEqual([true, true]);
  });

  it("a served photo carries no location: done takes the GPS tags out of the stored file", async () => {
    const n = await night();
    const up = await n.a.client.call("startAlbumPhoto", { params: n.m, body: jpeg });
    const path = arrive(jpegWithGps());
    await n.a.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: up.photoId } });
    const stored = env.storage.objects.get(`${ALBUM_BUCKET}/${path}`)!;
    expect(hasLocation(stored.bytes)).toBe(false);
    const [row] = await env.admin.sql<{ bytes: number }[]>`select bytes from public.plan_album_photos where id = ${up.photoId}`;
    expect(row!.bytes).toBe(stored.bytes.length);
  });
});

describe("who may not", () => {
  it("the share code alone, a guest of another plan, a removed member and a switched-off link can neither list nor add", async () => {
    const n = await night();
    const other = await night();
    const anon = caller(env);
    await expectApiError(anon.client.call("getGuestAlbum", { params: n.gp }), 401, "guest_token_invalid");
    await expectApiError(anon.client.call("startGuestAlbumPhoto", { params: n.gp, body: jpeg }), 401, "guest_token_invalid");
    await expectApiError(other.g.client.call("getGuestAlbum", { params: n.gp }), 401, "guest_token_invalid");
    await expectApiError(other.g.client.call("startGuestAlbumPhoto", { params: n.gp, body: jpeg }), 401, "guest_token_invalid");
    // A signed-in stranger and a member of another plan: no such Plan.
    await expectApiError(other.b.client.call("getAlbum", { params: n.m }), 404);
    await env.admin.sql`delete from public.plan_members where plan_id = ${n.planId} and user_id = ${n.b.userId}`;
    await expectApiError(n.b.client.call("getAlbum", { params: n.m }), 404);
    await expectApiError(n.b.client.call("startAlbumPhoto", { params: n.m, body: jpeg }), 404);
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where id = ${n.planId}`;
    await expectApiError(n.g.client.call("getGuestAlbum", { params: n.gp }), 404, "link_gone");
    await expectApiError(n.g.client.call("startGuestAlbumPhoto", { params: n.gp, body: jpeg }), 404, "link_gone");
    // A removed guest's token stops working.
    await env.admin.sql`delete from public.plan_guests where plan_id = ${other.planId}`;
    await expectApiError(other.g.client.call("getGuestAlbum", { params: other.gp }), 401, "guest_token_invalid");
    expect(signer.signed).toHaveLength(0);
  });

  it("a plan that has not happened, or was called off, has no album", async () => {
    const n = await night({ happen: false });
    await expectApiError(n.a.client.call("getAlbum", { params: n.m }), 409, "conflict");
    await expectApiError(n.g.client.call("getGuestAlbum", { params: n.gp }), 409, "conflict");
    await expectApiError(n.a.client.call("startAlbumPhoto", { params: n.m, body: jpeg }), 409, "conflict");
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${n.planId}`;
    await expectApiError(n.a.client.call("getAlbum", { params: n.m }), 409, "conflict");
    await expectApiError(n.g.client.call("getGuestAlbum", { params: n.gp }), 409, "plan_closed");
  });
});

describe("refused uploads", () => {
  it("no consent tick, a type other than jpg, png or webp, and too big are refused before any link", async () => {
    const n = await night();
    await expectApiError(n.a.client.call("startAlbumPhoto", { params: n.m, body: { ...jpeg, consent: false as never } }), 400, "bad_request");
    await expectApiError(n.a.client.call("startAlbumPhoto", { params: n.m, body: { contentType: "image/jpeg", bytes: 10 } as never }), 400, "bad_request");
    await expectApiError(n.a.client.call("startAlbumPhoto", { params: n.m, body: { ...jpeg, contentType: "image/gif" as never } }), 400, "bad_request");
    await expectApiError(n.a.client.call("startAlbumPhoto", { params: n.m, body: { ...jpeg, bytes: ALBUM_LIMITS.maxBytes + 1 } }), 400, "bad_request");
    expect(signer.signed).toHaveLength(0);
  });

  it("a file that is not the image it said, or bigger than the limit once there, is refused at done and its row and file go", async () => {
    const n = await night();
    const up = await n.a.client.call("startAlbumPhoto", { params: n.m, body: jpeg });
    const path = arrive(new TextEncoder().encode("GIF89a not a photo"));
    await expectApiError(n.a.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: up.photoId } }), 400, "bad_request");
    expect(await env.admin.sql`select 1 from public.plan_album_photos where id = ${up.photoId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from public.storage_deletions where path = ${path}`).toHaveLength(1);

    const big = await n.a.client.call("startAlbumPhoto", { params: n.m, body: jpeg });
    arrive(new Uint8Array(ALBUM_LIMITS.maxBytes + 10).fill(0xff));
    await expectApiError(n.a.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: big.photoId } }), 400, "bad_request");

    const early = await n.a.client.call("startAlbumPhoto", { params: n.m, body: jpeg });
    await expectApiError(n.a.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: early.photoId } }), 409, "conflict");
    // Someone else cannot finish your upload.
    await expectApiError(n.b.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: early.photoId } }), 404);
  });

  it("over the per-person limit is refused, and unfinished uploads count toward it", async () => {
    const n = await night();
    await env.admin.sql`
      insert into public.plan_album_photos (plan_id, user_id, path, content_type, bytes, consent_at, ready_at)
      select ${n.planId}, ${n.a.userId}, ${n.planId} || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 100, now(), now()
        from generate_series(1, ${ALBUM_LIMITS.perPerson - 1})`;
    expect((await n.a.client.call("getAlbum", { params: n.m })).canAdd).toBe(true);
    await n.a.client.call("startAlbumPhoto", { params: n.m, body: jpeg });
    expect((await n.a.client.call("getAlbum", { params: n.m })).canAdd).toBe(false);
    await expectApiError(n.a.client.call("startAlbumPhoto", { params: n.m, body: jpeg }), 409, "conflict");
    // Others still can.
    expect((await n.b.client.call("getAlbum", { params: n.m })).canAdd).toBe(true);
  });

  it("over the per-plan limit is refused", async () => {
    const n = await night();
    await env.admin.sql`
      insert into public.plan_album_photos (plan_id, guest_id, path, content_type, bytes, consent_at, ready_at)
      select ${n.planId}, (select id from public.plan_guests where plan_id = ${n.planId} limit 1),
             ${n.planId} || '/' || gen_random_uuid() || '.jpg', 'image/jpeg', 100, now(), now()
        from generate_series(1, ${ALBUM_LIMITS.perPlan})`;
    await expectApiError(n.b.client.call("startAlbumPhoto", { params: n.m, body: jpeg }), 409, "conflict");
  });
});

describe("removing", () => {
  it("the one who added it and the organiser can remove a photo; it stops being listed and its file is queued", async () => {
    const n = await night();
    const add = async (who: "b" | "g") => {
      const up = who === "b"
        ? await n.b.client.call("startAlbumPhoto", { params: n.m, body: jpeg })
        : await n.g.client.call("startGuestAlbumPhoto", { params: n.gp, body: jpeg });
      const path = arrive(jpegWithGps());
      if (who === "b") await n.b.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: up.photoId } });
      else await n.g.client.call("finishGuestAlbumPhoto", { params: { ...n.gp, photoId: up.photoId } });
      return { id: up.photoId, path };
    };
    const mine = await add("b");
    const theirs = await add("g");
    // The guest cannot remove the member's photo; the member cannot remove the guest's.
    await expectApiError(n.g.client.call("removeGuestAlbumPhoto", { params: { ...n.gp, photoId: mine.id } }), 403);
    await expectApiError(n.b.client.call("removeAlbumPhoto", { params: { ...n.m, photoId: theirs.id } }), 403);
    // The guest removes their own; the organiser removes the member's.
    expect((await n.g.client.call("removeGuestAlbumPhoto", { params: { ...n.gp, photoId: theirs.id } })).photos.map((p) => p.photoId)).toEqual([mine.id]);
    expect((await n.a.client.call("removeAlbumPhoto", { params: { ...n.m, photoId: mine.id } })).photos).toEqual([]);
    const queued = await env.admin.sql<{ path: string; fromTable: string; reason: string }[]>`
      select path, from_table, reason from public.storage_deletions where path in ${env.admin.sql([mine.path, theirs.path])} order by path`;
    expect(queued.map((q) => [q.fromTable, q.reason])).toEqual([["plan_album_photos", "album photo removed"], ["plan_album_photos", "album photo removed"]]);
    await expectApiError(n.a.client.call("removeAlbumPhoto", { params: { ...n.m, photoId: mine.id } }), 404);
  });
});

describe("reporting and taking down a photo (review round 1, finding 4)", () => {
  async function onePhoto(n: Awaited<ReturnType<typeof night>>) {
    const up = await n.g.client.call("startGuestAlbumPhoto", { params: n.gp, body: jpeg });
    const path = arrive(jpegWithGps());
    await n.g.client.call("finishGuestAlbumPhoto", { params: { ...n.gp, photoId: up.photoId } });
    return { id: up.photoId, path };
  }
  // A real JSON value. `${JSON.stringify(x)}::jsonb` would be wrapped in a second layer of JSON by the driver.
  const targets = (id: string) => env.admin.sql.json([{ table: "plan_album_photos", id }]);

  it("a member and a joined guest can report a photo; it lands once in the takedown queue", async () => {
    const n = await night();
    const photo = await onePhoto(n);
    expect(await n.b.client.call("reportAlbumPhoto", { params: { ...n.m, photoId: photo.id }, body: { note: "That is me" } })).toEqual({ received: true });
    expect(await n.a.client.call("reportAlbumPhoto", { params: { ...n.m, photoId: photo.id }, body: {} })).toEqual({ received: true });
    const rows = await env.admin.sql<{ channel: string; state: string }[]>`
      select channel, state from public.takedown_requests where targets @> ${targets(photo.id)}::jsonb`;
    expect(rows).toEqual([{ channel: "listing_button", state: "received" }]);
  });

  it("a guest can report a member's photo", async () => {
    const n = await night();
    const up = await n.b.client.call("startAlbumPhoto", { params: n.m, body: jpeg });
    arrive(jpegWithGps());
    await n.b.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: up.photoId } });
    expect(await n.g.client.call("reportGuestAlbumPhoto", { params: { ...n.gp, photoId: up.photoId }, body: {} })).toEqual({ received: true });
  });

  it("someone not on the plan, or a link code alone, cannot report; an unknown photo is 404", async () => {
    const n = await night();
    const photo = await onePhoto(n);
    const stranger = await signIn(env);
    // 404, like every other "who may not" case in this file: a stranger learns nothing about the Plan.
    await expectApiError(stranger.client.call("reportAlbumPhoto", { params: { ...n.m, photoId: photo.id }, body: {} }), 404);
    await expectApiError(caller(env).client.call("reportGuestAlbumPhoto", { params: { ...n.gp, photoId: photo.id }, body: {} }), 401, "guest_token_invalid");
    await expectApiError(n.b.client.call("reportAlbumPhoto", { params: { ...n.m, photoId: "00000000-0000-4000-8000-000000000000" }, body: {} }), 404);
    const rows = await env.admin.sql`select 1 from public.takedown_requests where targets @> ${targets(photo.id)}::jsonb`;
    expect(rows).toHaveLength(0);
  });

  it("staff can target the photo; hide takes it out of the album, reject shows it again, remove clears its path and queues the file", async () => {
    const n = await night();
    const photo = await onePhoto(n);
    await n.b.client.call("reportAlbumPhoto", { params: { ...n.m, photoId: photo.id }, body: {} });
    const [req] = await env.admin.sql<{ id: string }[]>`select id from public.takedown_requests where targets @> ${targets(photo.id)}::jsonb`;
    const staff = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff.userId}, 'founder')`;
    const act = (action: string, reason?: string) =>
      env.admin.sql`select private.admin_takedown_act(${staff.userId}, ${req!.id}, ${action}, ${reason ?? null})`;
    const album = async () => (await n.b.client.call("getAlbum", { params: n.m })).photos.map((p) => p.photoId);
    await env.admin.sql`select private.admin_takedown_targets(${staff.userId}, ${req!.id}, ${targets(photo.id)})`;
    await act("hide");
    expect(await album()).toEqual([]);
    await act("reject", "This is a normal party photo.");
    expect(await album()).toEqual([photo.id]);

    // A second request, decided "remove": the path is cleared and the file queued for deletion.
    await n.b.client.call("reportAlbumPhoto", { params: { ...n.m, photoId: photo.id }, body: {} });
    const [req2] = await env.admin.sql<{ id: string }[]>`
      select id from public.takedown_requests where targets @> ${targets(photo.id)}::jsonb and state = 'received'`;
    await env.admin.sql`select private.admin_takedown_act(${staff.userId}, ${req2!.id}, 'remove', 'Asked by a person in it.')`;
    expect(await album()).toEqual([]);
    const [row] = await env.admin.sql<{ path: string | null; removedAt: Date | null }[]>`select path, removed_at from public.plan_album_photos where id = ${photo.id}`;
    expect(row).toMatchObject({ path: null });
    expect(row!.removedAt).not.toBeNull();
    const queued = await env.admin.sql`select 1 from public.storage_deletions where path = ${photo.path}`;
    expect(queued).toHaveLength(1);
  });
});

describe("data rights", () => {
  it("download my data includes a member's album photos, and account deletion removes them and queues the files", async () => {
    const n = await night();
    const up = await n.b.client.call("startAlbumPhoto", { params: n.m, body: jpeg });
    const path = arrive(jpegWithGps());
    await n.b.client.call("finishAlbumPhoto", { params: { ...n.m, photoId: up.photoId } });
    const [doc] = await env.admin.sql<{ d: { tables: Record<string, { id: string }[]> } }[]>`select private.export_user_data(${n.b.userId}) as d`;
    expect(doc!.d.tables["plan_album_photos.user_id"]!.map((r) => r.id)).toEqual([up.photoId]);
    await env.admin.sql`select private.delete_account(${n.b.userId})`;
    expect(await env.admin.sql`select 1 from public.plan_album_photos where id = ${up.photoId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from public.storage_deletions where path = ${path}`).toHaveLength(1);
  });
});

describe("no Storage set up", () => {
  it("the album says photos are not switched on, and adding answers 503", async () => {
    setUploadSigner(null);
    const n = await night();
    const v = await n.a.client.call("getAlbum", { params: n.m });
    expect(v).toMatchObject({ switchedOn: false, canAdd: false, photos: [] });
    expect((await n.g.client.call("getGuestAlbum", { params: n.gp })).switchedOn).toBe(false);
    await expectApiError(n.a.client.call("startAlbumPhoto", { params: n.m, body: jpeg }), 503, "unavailable");
  });
});
