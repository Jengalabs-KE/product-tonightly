/**
 * pxeight: somebody deletes their account and keeps their Takes. When the 7 days are over, the Takes and their
 * photos are still there, as a former user's.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SupabaseStorage } from "../../src/lib/providers";
import { MemoryUploadSigner, setUploadSigner } from "../../src/modules/system/uploads";
import { jobHandlers } from "../../src/worker/handlers";
import { caller, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => { env = await testEnv(); });
afterAll(async () => { await env.close(); });
beforeEach(() => setUploadSigner(new MemoryUploadSigner()));
afterEach(() => { setUploadSigner(null); env.storage.fail = false; });

type Photo = { id: string; path?: string; url: string | null; dishTag: string | null };
type Take = { id: string; author: unknown; formerUser: boolean; text: string; photos: Photo[] };
const run = (kind: string) => jobHandlers[kind]!(env.deps, { id: 0, kind, payload: {}, attempts: 1, maxAttempts: 3 });
const stored = (path: string) => env.storage.objects.get(`takes/${path}`)?.bytes;
/** The signed links of the tests name the stored file. */
const fileOf = (p: Photo) => /\/sign\/takes\/([^?]+)/.exec(p.url ?? "")?.[1] ?? "";

/** A person with two Takes, two photos on the first and one on the second, who asks for deletion and keeps the Takes. */
async function leaver() {
  const a = await signIn(env);
  const places = await seedPlaces(env, 2);
  const files: string[] = [];
  const post = async (placeId: string, text: string, n: number) => {
    const photos = [];
    for (let i = 0; i < n; i++) {
      const { path } = await a.client.call("createUploadLink", { body: { purpose: "take_photo", contentType: "image/jpeg", bytes: 3 } });
      files.push(path);
      env.storage.objects.set(`takes/${path}`, { bytes: new Uint8Array([files.length, 7, 7]), contentType: "image/jpeg" });
      photos.push({ path, dishTag: `Dish ${files.length}` });
    }
    const res = await a.raw("POST", "/takes", { placeId, overall: 4, text, photos });
    expect(res.status).toBe(201);
    return ((await res.json()) as { take: Take }).take;
  };
  const one = await post(places[0]!, "The first one", 2);
  const two = await post(places[1]!, "The second one", 1);
  expect((await a.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: true })).status).toBe(202);
  return { a, places, files, takes: [one, two] };
}
/** The 7 days are over, and the nightly sweep ran. */
async function aWeekLater(userId: string) {
  await env.admin.sql`update public.users set deleted_at = now() - interval '1 second' where id = ${userId}`;
  await run("system.retention_sweep");
  expect(await env.admin.sql`select 1 from public.users where id = ${userId}`).toHaveLength(0);
}
const visitor = async (path: string) => {
  const res = await caller(env).raw("GET", path);
  expect(res.status).toBe(200);
  return res.text();
};

describe("photos on Takes kept after an account is deleted", () => {
  it("a week later: the photos still show, as a former user's, each under a name of its own", async () => {
    const { a, places, files, takes } = await leaver();
    await aWeekLater(a.userId);
    await run("system.storage_deletions");

    const bodies = [await visitor(`/takes/${takes[0]!.id}`), await visitor(`/takes/${takes[1]!.id}`),
      await visitor(`/places/${places[0]}/takes`), await visitor(`/places/${places[1]}/takes`)];
    for (const b of bodies) expect(b).not.toContain(a.userId);
    const kept = bodies.slice(0, 2).map((b) => (JSON.parse(b) as { take: Take }).take);
    expect(kept.map((t) => [t.author, t.formerUser, t.text])).toEqual([[null, true, "The first one"], [null, true, "The second one"]]);

    const photos = kept.flatMap((t) => t.photos);
    expect(photos.map((p) => p.dishTag)).toEqual(["Dish 1", "Dish 2", "Dish 3"]);
    expect(photos.map((p) => p.path)).toEqual([undefined, undefined, undefined]);
    expect(photos.map((p) => stored(fileOf(p))?.[0])).toEqual([1, 2, 3]); // the same pictures, in the same order
    expect(new Set(photos.map((p) => fileOf(p).split("/")[0])).size).toBe(3);
    for (const f of files) expect(stored(f)).toBeUndefined();
    expect(await env.admin.sql`select 1 from public.take_media where storage_path like ${`${a.userId}/%`} or move_from is not null`).toHaveLength(0);
  });

  it("before the files moved: the photo is not shown yet, and nothing is lost", async () => {
    const { a, files, takes } = await leaver();
    await aWeekLater(a.userId);
    env.storage.fail = true; // the photo store is down
    await run("system.storage_deletions");
    const body = await visitor(`/takes/${takes[0]!.id}`);
    expect(body).not.toContain(a.userId);
    expect((JSON.parse(body) as { take: Take }).take.photos.map((p) => p.url)).toEqual([null, null]);
    for (const f of files) expect(stored(f)).toBeDefined(); // nothing is lost
    env.storage.fail = false;
    await run("system.storage_deletions");
    const { take } = JSON.parse(await visitor(`/takes/${takes[0]!.id}`)) as { take: Take };
    expect(take.photos.map((p) => stored(fileOf(p))?.[0])).toEqual([1, 2]);
    for (const f of files) expect(stored(f)).toBeUndefined();
  });

  it("a photo whose file never came, and one taken away while it moved, leave nothing behind", async () => {
    const { a, files, takes } = await leaver();
    env.storage.objects.delete(`takes/${files[0]}`);
    await aWeekLater(a.userId);
    const upload = env.storage.upload.bind(env.storage);
    let to = "";
    env.storage.upload = async (bucket, path, bytes, type) => {
      if (bytes[0] === 2) {
        to = path;
        await env.admin.sql`delete from public.take_media where storage_path = ${path}`;
        await env.admin.sql`update public.storage_deletions set done_at = now(), outcome = 'deleted' where path = ${path}`;
      }
      return upload(bucket, path, bytes, type);
    };
    try {
      await run("system.storage_deletions");
    } finally {
      env.storage.upload = upload;
    }
    await run("system.storage_deletions");
    expect(to).not.toBe("");
    for (const f of [...files, to]) expect(stored(f)).toBeUndefined();
    expect(await env.admin.sql`select 1 from public.take_media where move_from is not null`).toHaveLength(0);
    expect((JSON.parse(await visitor(`/takes/${takes[0]!.id}`)) as { take: Take }).take.photos).toHaveLength(1);
  });
});

describe("where a photo is stored", () => {
  it("is told to the writer, who needs it to edit; a reader gets the link", async () => {
    const { a, files, takes } = await leaver();
    expect((await a.raw("DELETE", "/me/account-deletion")).status).toBe(200);
    const mine = ((await (await a.raw("GET", `/takes/${takes[0]!.id}`)).json()) as { take: Take }).take;
    expect(mine.photos.map((p) => p.path)).toEqual(files.slice(0, 2));
    const reader = await signIn(env);
    for (const res of [await reader.raw("GET", `/takes/${takes[0]!.id}`), await caller(env).raw("GET", `/takes/${takes[0]!.id}`)]) {
      const { photos } = ((await res.json()) as { take: Take }).take;
      expect(photos.map((p) => [p.path, !!p.url])).toEqual([[undefined, true], [undefined, true]]);
    }
  });
});

describe("the store's answer when a file can't be read", () => {
  const read = (status: number, body: unknown) =>
    new SupabaseStorage("http://storage.test", "made-up", async () => new Response(JSON.stringify(body), { status })).download("takes", "a/b.jpg", 100);

  it("is 'not there' only when the store says so; anything else is tried again", async () => {
    expect(await read(404, {})).toBeNull();
    expect(await read(400, { statusCode: "404", error: "not_found", message: "Object not found" })).toBeNull();
    await expect(read(400, { statusCode: "403", error: "Unauthorized", message: "signature verification failed" })).rejects.toThrow("storage refused a read");
    await expect(read(400, null)).rejects.toThrow("storage refused a read");
  });
});
