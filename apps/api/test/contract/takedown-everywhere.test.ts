/**
 * pf18: one takedown request for a place, an event and a photo, seen the way web and phone see it (the public
 * API), then the worker's file-deletion job. The store-by-store drill, with the importers, is
 * infra/jobs/drill/test_takedown_everywhere.py. All made-up people, places and events.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryUploadSigner, setUploadSigner } from "../../src/modules/system/uploads";
import { jobHandlers } from "../../src/worker/handlers";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
  setUploadSigner(new MemoryUploadSigner());
});
afterAll(async () => {
  setUploadSigner(null);
  await env.close();
});

async function nameOf(placeId: string): Promise<string> {
  const [p] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${placeId}`;
  return p!.name;
}

/** The Takes routes, read raw (they are not in the shared contract client). */
async function takes(who: ReturnType<typeof caller>, path: string): Promise<{ id: string }[]> {
  const res = await who.raw("GET", path);
  expect(res.status, path).toBe(200);
  return ((await res.json()) as { takes: { id: string }[] }).takes;
}

async function takeWithPhoto(authorId: string, placeId: string) {
  const [take] = await env.admin.sql<{ id: string }[]>`
    insert into public.takes (place_id, author_id, overall, body, visited_on, status)
    values (${placeId}, ${authorId}, 4, 'A made-up drill Take.', current_date, 'live') returning id`;
  const path = `${authorId}/${randomUUID()}.jpg`;
  const [media] = await env.admin.sql<{ id: string }[]>`
    insert into public.take_media (take_id, storage_path, share_consent, share_consent_at)
    values (${take!.id}, ${path}, true, now()) returning id`;
  const copy = `${placeId}/${media!.id}.jpg`;
  await env.admin.sql`update public.take_media set place_copy_path = ${copy} where id = ${media!.id}`;
  return { takeId: take!.id, mediaId: media!.id, path, copy };
}

describe("one takedown request, seen from the API (pf18)", () => {
  it("removes a place, an event and a photo from every public answer, and queues and deletes the files", async () => {
    const web = caller(env);
    const anon = web.client;
    const [gone, stays] = await seedPlaces(env, 2);
    const event = await seedEvent(env, stays!);
    const author = await signIn(env);
    const goneTake = await takeWithPhoto(author.userId, gone!);
    const staysTake = await takeWithPhoto(author.userId, stays!);
    const goneName = await nameOf(gone!);
    const [eventRow] = await env.admin.sql<{ title: string }[]>`select title from public.events where id = ${event}`;
    await env.admin.sql`select ranking.refresh_places(array[${gone!}, ${stays!}]::uuid[])`;
    await env.admin.sql`select ranking.refresh_events(array[${event}]::uuid[])`;

    const found = async (q: string) => JSON.stringify(await anon.call("search", { query: { q, lat: -1.29, lng: 36.78 } }));
    expect((await anon.call("getPlace", { params: { placeId: gone! } })).place.name).toBe(goneName);
    expect(await takes(web, `/places/${gone!}/takes`)).toHaveLength(1);
    expect((await anon.call("getEvent", { params: { eventId: event } })).event.id).toBe(event);
    expect((await anon.call("getPlace", { params: { placeId: stays! } })).place.photos?.map((p) => p.id)).toContain(staysTake.mediaId);
    expect(await found(goneName)).toContain(gone!);
    expect(await found(eventRow!.title)).toContain(event);

    // A group's plan that already has the venue on it.
    const { plan } = await author.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    expect((await author.raw("POST", `/plans/${plan.id}/pitches`, { placeId: gone! })).status).toBe(201);
    const planPaths = [`/plans/${plan.id}`, `/plans/${plan.id}/pitches`, "/plans"];
    const planText = async () => (await Promise.all(planPaths.map(async (p) => (await author.raw("GET", p)).text()))).join("\n");
    expect(await planText()).toContain(goneName);

    // One request, run by the founder the way the console does it: the listings, then the named photo.
    const founder = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${founder.userId}, 'founder')`;
    const [req] = await env.admin.sql<{ id: string }[]>`
      insert into public.takedown_requests (channel, scope, targets) values ('email', 'venue', '[]'::jsonb) returning id`;
    const targets = [{ table: "places", id: gone! }, { table: "events", id: event }, `item:photo:${staysTake.mediaId}`];
    await env.admin.service(null, async (tx) => {
      await tx`select private.admin_takedown_targets(${founder.userId}, ${req!.id}, ${tx.json(targets)})`;
      await tx`select private.admin_takedown_act(${founder.userId}, ${req!.id}, 'hide')`;
      await tx`select private.admin_takedown_act(${founder.userId}, ${req!.id}, 'remove')`;
      await tx`select private.admin_takedown_item(${founder.userId}, ${req!.id}, 'photo', ${staysTake.mediaId})`;
    });
    await env.admin.sql`select ranking.refresh_dirty()`;

    await expectApiError(anon.call("getPlace", { params: { placeId: gone! } }), 404, "not_found");
    await expectApiError(anon.call("getPlaceBuzz", { params: { placeId: gone! } }), 404, "not_found");
    await expectApiError(anon.call("getEvent", { params: { eventId: event } }), 404, "not_found");
    expect(await takes(web, `/places/${gone!}/takes`)).toEqual([]);
    expect(await takes(web, `/events/${event}/takes`)).toEqual([]);
    expect(await (await web.raw("GET", `/places/${gone!}/dishes`)).json()).toMatchObject({ dishes: [] });
    expect((await anon.call("getPlace", { params: { placeId: stays! } })).place.photos).toEqual([]);
    expect(await found(goneName)).not.toContain(gone!);
    expect(await found(eventRow!.title)).not.toContain(event);
    for (const lists of [await anon.call("searchPlaces", { query: { q: goneName } }), await anon.call("listEvents", { query: {} })]) {
      const text = JSON.stringify(lists);
      expect(text).not.toContain(gone!);
      expect(text).not.toContain(event);
    }
    expect(await planText()).not.toContain(goneName);
    // The author still has their own Take about the removed venue.
    expect((await takes(author, "/me/takes")).map((t) => t.id)).toContain(goneTake.takeId);

    const files = [staysTake.path, staysTake.copy, goneTake.copy];
    const queued = async () => env.admin.sql<{ path: string; done: boolean }[]>`
      select path, done_at is not null as done from public.storage_deletions where path = any(${files}) order by path`;
    expect((await queued()).map((r) => r.path)).toEqual([...files].sort());
    await jobHandlers["system.storage_deletions"]!(env.deps, { id: 0, kind: "system.storage_deletions", payload: {}, attempts: 1, maxAttempts: 3 });
    expect((await queued()).every((r) => r.done)).toBe(true);
    expect(env.storage.removed.map((r) => r.path)).toEqual(expect.arrayContaining(files));
  });
});
